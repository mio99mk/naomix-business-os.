import {randomUUID} from 'node:crypto';

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const currency = /^[A-Z]{3}$/;
const decimal = /^(0|[1-9]\d{0,14})(\.\d{1,2})?$/;
const money = value => typeof value === 'string' && decimal.test(value);
const positive = value => money(value) && /[1-9]/.test(value);
const short = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 160 && !value.includes('\0');
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000') &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;

export function validFinanceInput(type, input) {
  if (!input || typeof input !== 'object') return false;
  switch (type) {
    case 'invoices': return short(input.number) && short(input.customer) && day(input.due_date) && currency.test(input.currency) && positive(input.amount);
    case 'payments': return uuid.test(input.ledger_id);
    case 'allocations': return uuid.test(input.payment_id) && uuid.test(input.invoice_id) && money(input.amount);
    case 'reserves': return currency.test(input.currency) && money(input.amount);
    default: return false;
  }
}
function fail(status, message) { throw Object.assign(new Error(message), {status}); }

async function state(db, workspace) {
  const read = async sql => (await db.query(sql,[workspace])).rows;
  const invoices = await read(`SELECT i.id,i.number,i.customer,i.due_date::text,i.currency,i.amount,
    i.amount-coalesce(sum(a.amount),0) AS outstanding FROM invoices i LEFT JOIN allocations a
    ON (a.workspace_id,a.invoice_id)=(i.workspace_id,i.id) WHERE i.workspace_id=$1
    GROUP BY i.workspace_id,i.id ORDER BY i.due_date NULLS LAST,i.number`);
  const payments = await read(`SELECT p.id,p.currency,p.amount,l.title,l.date::text,
    p.amount-coalesce(sum(a.amount),0) AS available FROM payments p LEFT JOIN allocations a
    ON (a.workspace_id,a.payment_id)=(p.workspace_id,p.id) LEFT JOIN ledger_entries l
    ON (l.workspace_id,l.id)=(p.workspace_id,p.ledger_id) WHERE p.workspace_id=$1
    GROUP BY p.workspace_id,p.id,l.title,l.date ORDER BY l.date DESC NULLS LAST,p.id`);
  const receipts = await read(`SELECT id,title,date::text,currency,amount FROM ledger_entries l WHERE workspace_id=$1 AND direction='income'
    AND NOT EXISTS (SELECT 1 FROM payments p WHERE (p.workspace_id,p.ledger_id)=(l.workspace_id,l.id)) ORDER BY date DESC,id`);
  const allocations = await read('SELECT invoice_id,payment_id,amount FROM allocations WHERE workspace_id=$1');
  const reserves = await read(`WITH cash AS (SELECT currency,sum(CASE WHEN direction='income' THEN amount ELSE -amount END) AS net
    FROM ledger_entries WHERE workspace_id=$1 GROUP BY currency), targets AS (SELECT currency,amount FROM reserve_targets WHERE workspace_id=$1)
    SELECT currency,coalesce(net,0) AS net,coalesce(amount,0) AS target,coalesce(net,0)-coalesce(amount,0) AS after_reserve
    FROM cash FULL JOIN targets USING(currency) ORDER BY currency`);
  return {invoices,payments,receipts,allocations,reserves};
}

async function write(db,w,type,b) {
  if (type === 'invoices') {
    await db.query('INSERT INTO invoices(workspace_id,id,number,customer,due_date,currency,amount) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [w,randomUUID(),b.number.trim(),b.customer.trim(),b.due_date,b.currency,b.amount]);
  } else if (type === 'payments') {
    const receipt = await db.query("SELECT amount,currency FROM ledger_entries WHERE workspace_id=$1 AND id=$2 AND direction='income' FOR UPDATE",[w,b.ledger_id]);
    if (!receipt.rowCount) fail(404,'Приливот не е пронајден.');
    const {amount,currency} = receipt.rows[0];
    await db.query('INSERT INTO payments(workspace_id,id,ledger_id,currency,amount) VALUES($1,$2,$3,$4,$5) ON CONFLICT(workspace_id,ledger_id) DO NOTHING',[w,randomUUID(),b.ledger_id,currency,amount]);
  } else if (type === 'reserves') {
    await db.query('INSERT INTO reserve_targets VALUES ($1,$2,$3) ON CONFLICT(workspace_id,currency) DO UPDATE SET amount=excluded.amount',[w,b.currency,b.amount]);
  } else {
    // All allocations acquire the payment lock then the invoice lock, including edits and removals.
    const pay = await db.query('SELECT currency FROM payments WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[w,b.payment_id]);
    const bill = await db.query('SELECT currency FROM invoices WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[w,b.invoice_id]);
    if (!pay.rowCount || !bill.rowCount) fail(404,'Фактурата или уплатата не е пронајдена.');
    if (pay.rows[0].currency !== bill.rows[0].currency) fail(422,'Валутите мора да се совпаѓаат.');
    const limits = await db.query(`SELECT
      $4::numeric <= p.amount-coalesce((SELECT sum(amount) FROM allocations WHERE workspace_id=$1 AND payment_id=$2 AND invoice_id<>$3),0)
      AND $4::numeric <= i.amount-coalesce((SELECT sum(amount) FROM allocations WHERE workspace_id=$1 AND invoice_id=$3 AND payment_id<>$2),0) AS fits
      FROM payments p, invoices i WHERE p.workspace_id=$1 AND i.workspace_id=$1 AND p.id=$2 AND i.id=$3`,[w,b.payment_id,b.invoice_id,b.amount]);
    if (!limits.rows[0].fits) fail(409,'Износот го надминува салдото на фактурата или уплатата.');
    if (!positive(b.amount)) {
      await db.query('DELETE FROM allocations WHERE workspace_id=$1 AND payment_id=$2 AND invoice_id=$3',[w,b.payment_id,b.invoice_id]);
    } else {
      await db.query(`INSERT INTO allocations(workspace_id,payment_id,invoice_id,amount) VALUES ($1,$2,$3,$4)
        ON CONFLICT(workspace_id,invoice_id,payment_id) DO UPDATE SET amount=excluded.amount`,[w,b.payment_id,b.invoice_id,b.amount]);
    }
  }
}

export async function finance({path,method,userId,pool,body,send}) {
  const match = /^\/api\/v1\/workspaces\/([^/]+)\/finance(?:\/(invoices|payments|allocations|reserves))?$/.exec(path);
  if (!match) return false;
  const [, workspace,type] = match;
  const reply=(status,data)=>{send(status,data);return true;};
  if (!uuid.test(workspace)) return reply(404,{error:'Workspace not found'});
  if ((type && method !== 'POST') || (!type && method !== 'GET')) return reply(405,{error:'Unsupported method'});
  const db=await pool.connect();
  try {
    await db.query(type ? 'BEGIN' : 'BEGIN ISOLATION LEVEL REPEATABLE READ');
    const owner=await db.query("SELECT 1 FROM memberships WHERE workspace_id=$1 AND user_id=$2 AND role='owner' FOR SHARE",[workspace,userId]);
    if (!owner.rowCount) fail(403,'Forbidden');
    let result={ok:true};
    if (!type) result=await state(db,workspace);
    else {
      const input=await body();
      if (!validFinanceInput(type,input)) fail(422,'Провери ги внесените податоци.');
      await write(db,workspace,type,input);
      await db.query('INSERT INTO audit_logs(workspace_id,user_id,action) VALUES($1,$2,$3)',[workspace,userId,'finance.'+type]);
    }
    await db.query('COMMIT');
    return reply(200,result);
  } catch (error) {
    await db.query('ROLLBACK');
    if (error.code==='23505') return reply(409,{error:'Бројот на фактурата веќе постои.'});
    throw error;
  } finally {db.release();}
}

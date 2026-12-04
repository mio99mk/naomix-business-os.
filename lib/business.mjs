export function match(gates){if(!Array.isArray(gates)||!gates.length)return false;return gates.every(x=>x===true)}
export function mastery(correct,total,threshold=95){if(!Number.isInteger(correct)||!Number.isInteger(total)||total<=0||correct<0||correct>total||!Number.isFinite(threshold)||threshold<0||threshold>100)throw new RangeError('Invalid assessment');return correct*100>=total*threshold}
export function profitCents(revenue,cost){if(typeof revenue!=='bigint'||typeof cost!=='bigint'||revenue<0n||cost<0n)throw new RangeError('Use nonnegative integer cents');return revenue-cost}

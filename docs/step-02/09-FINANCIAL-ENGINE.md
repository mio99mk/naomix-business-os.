# 09-FINANCIAL-ENGINE

Status: technical draft, 2026-12-04.

Brokerage revenue = agreed commission, not full client contract. Subcontracting/direct execution revenue = contracted consideration excluding VAT. Contribution = revenue-direct costs; margin = contribution/revenue if revenue>0 else null; markup = contribution/cost if cost>0 else null. Reserve planning only; operating profit subtracts overhead. Cash flow = receipts-payments by date. Invoice balance = total minus allocated payments/credits. Exact decimal arithmetic, currency-specific rounding, explicit FX rate/date. Example 10000-7500-500=2000 contribution, 20% margin; 500 reserve -> 1500 planned remainder. Tax treatment manual pending professional verification. Test zero, negative, partial, overdue, duplicate payment.

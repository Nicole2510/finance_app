import { categoryGroups } from './categoryGroups'
import { formatMoney } from './money'
import type { Transaction } from './types'

// How a transaction shows up in lists. Adjustments, lending and transfers have
// no category, so they get their own name, icon and pill. Used everywhere transactions appear.
export function describeTransaction(t: Transaction) {
  if (t.type === 'ADJUSTMENT') {
    const negative = t.amount.startsWith('-')
    return {
      emoji: '⚖️',
      name: 'Balance adjustment',
      pill: { label: 'Adjustment', className: 'adjustment' },
      // e.g. "-3.15" → "−$3.15"; formatting the amount without its own minus
      amountText: `${negative ? '−' : '+'}${formatMoney(negative ? t.amount.slice(1) : t.amount)}`,
      isIncome: false,
    }
  }

  // Lending isn't spending or income, so it gets its own name and pill too
  if (t.type === 'LEND_OUT' || t.type === 'LEND_BACK') {
    const back = t.type === 'LEND_BACK'
    return {
      emoji: '🤝',
      name: `${back ? 'Paid back' : 'Lent'}${t.debt ? `: ${t.debt.name}` : ''}`,
      pill: { label: 'Lending', className: 'lending' },
      amountText: `${back ? '+' : '−'}${formatMoney(t.amount)}`,
      isIncome: back, // money coming in shows in green
    }
  }

  // A transfer moves your own money, so it has no plus or minus. Money put
  // into savings or investments gets a Savings pill: it counts toward your plan.
  if (t.type === 'TRANSFER') {
    const saving = t.toAccount?.type === 'SAVINGS' || t.toAccount?.type === 'INVESTMENT'
    return {
      emoji: '⇄',
      name: `${t.account.name} → ${t.toAccount?.name ?? '?'}`,
      pill: saving
        ? { label: 'Savings', className: 'savings' }
        : { label: 'Transfer', className: 'transfer' },
      amountText: formatMoney(t.amount),
      isIncome: false,
    }
  }

  const isIncome = t.type === 'INCOME'
  return {
    emoji: t.category?.emoji ?? '·',
    name: t.category?.name ?? 'Uncategorised',
    pill: t.category
      ? { label: categoryGroups[t.category.group].label, className: t.category.group.toLowerCase() }
      : null,
    amountText: `${isIncome ? '+' : '−'}${formatMoney(t.amount)}`,
    isIncome,
  }
}

// A transaction's effect as a signed amount, for adding up a selection: money
// in is positive, money out negative, and adjustments carry their own sign.
// A transfer stays within your own accounts, so it adds nothing.
export function signedAmount(t: Transaction) {
  if (t.type === 'TRANSFER') return '0.00'
  return t.type === 'EXPENSE' || t.type === 'LEND_OUT' ? `-${t.amount}` : t.amount
}

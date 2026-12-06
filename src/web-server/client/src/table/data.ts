export type Invoice = {
  id: string
  customer: string
  status: 'Paid' | 'Pending' | 'Overdue'
  method: string
  amount: number
}

export const invoices: Invoice[] = [
  {
    id: 'INV-001',
    customer: 'Northwind Labs',
    status: 'Paid',
    method: 'Credit card',
    amount: 250,
  },
  {
    id: 'INV-002',
    customer: 'Blue Harbor',
    status: 'Pending',
    method: 'Bank transfer',
    amount: 1150.5,
  },
  {
    id: 'INV-003',
    customer: 'Quartz Studio',
    status: 'Overdue',
    method: 'Credit card',
    amount: 349.99,
  },
  {
    id: 'INV-004',
    customer: 'Fable & Finch',
    status: 'Paid',
    method: 'PayPal',
    amount: 72,
  },
  {
    id: 'INV-005',
    customer: 'Atlas Freight',
    status: 'Paid',
    method: 'Bank transfer',
    amount: 4820,
  },
  {
    id: 'INV-006',
    customer: 'Lumen Works',
    status: 'Pending',
    method: 'Credit card',
    amount: 615.25,
  },
  {
    id: 'INV-007',
    customer: 'Cedar & Co',
    status: 'Overdue',
    method: 'PayPal',
    amount: 99,
  },
  {
    id: 'INV-008',
    customer: 'Orbit Supply',
    status: 'Paid',
    method: 'Credit card',
    amount: 1280.75,
  },
]

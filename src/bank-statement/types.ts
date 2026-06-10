export interface ParsedTransaction {
  date: Date;
  description: string;
  amount: number;
  type: 'lodgement' | 'withdrawal';
}

export interface ParsedStatement {
  openingBalance: number;
  closingBalance: number;
  transactions: ParsedTransaction[];
}

export interface PendingWithdrawal {
  date: Date;
  amount: number;
  rawDescription: string;
}

export interface CompletedExpenditure {
  date: Date;
  amount: number;
  description: string;
  type: 'CONGREGATION' | 'WW_FORWARD' | 'BANK_CHARGE';
}

export interface MatchedLodgement {
  lodgement: ParsedTransaction;
  collectionIds: string[];
}

export interface UnmatchedLodgement {
  lodgement: ParsedTransaction;
}

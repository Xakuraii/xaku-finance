export interface DocStep {
  title: string;
  detail: string;
}

export interface DocExample {
  title: string;
  scenario: string;
  steps: string[];
  result: string;
}

export interface DocFeature {
  name: string;
  description: string;
}

export interface DocTable {
  headers: string[];
  rows: string[][];
}

export interface DocGuide {
  id: string;
  group: "tabs" | "guides";
  title: string;
  route?: string;
  subtitle: string;
  overview: {
    whatFor: string;
    whyUseful: string;
    whenToUse: string;
  };
  features: DocFeature[];
  howToUse: DocStep[];
  examples: DocExample[];
  understandingResults?: string[];
  table?: DocTable;
  tips?: string[];
  commonMistakes?: string[];
}

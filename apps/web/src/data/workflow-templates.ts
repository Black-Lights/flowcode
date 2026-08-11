// apps/web/src/data/workflow-templates.ts
//
// Predefined workflow templates for common pipeline patterns.
// Shown in CommandBar when the input is empty so users can
// quick-start a pipeline instead of typing from scratch.

// ============================================================
//  Types
// ============================================================

export interface WorkflowTemplate {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: WorkflowCategory;
  readonly command: string;
  readonly tags: readonly string[];
  readonly estimatedBlocks: number;
}

export const WORKFLOW_CATEGORY = {
  DATA_ANALYSIS: 'data-analysis',
  ML_CLASSIFICATION: 'ml-classification',
  ML_REGRESSION: 'ml-regression',
  NLP: 'nlp',
  DATA_CLEANING: 'data-cleaning',
  TIME_SERIES: 'time-series',
} as const;

export type WorkflowCategory = (typeof WORKFLOW_CATEGORY)[keyof typeof WORKFLOW_CATEGORY];

// ============================================================
//  Template Library
// ============================================================

export const WORKFLOW_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    id: 'tpl-data-analysis',
    name: 'Data Analysis',
    description: 'Load a CSV, perform exploratory data analysis, and create visualizations.',
    category: WORKFLOW_CATEGORY.DATA_ANALYSIS,
    command: 'Load CSV, perform EDA with summary statistics, and create visualizations',
    tags: ['csv', 'eda', 'visualization', 'pandas'],
    estimatedBlocks: 3,
  },
  {
    id: 'tpl-ml-classification',
    name: 'ML Classification',
    description: 'Load data, preprocess, engineer features, train a classifier, and evaluate.',
    category: WORKFLOW_CATEGORY.ML_CLASSIFICATION,
    command:
      'Load CSV, preprocess with StandardScaler, train RandomForestClassifier, and evaluate with accuracy and confusion matrix',
    tags: ['classification', 'random-forest', 'sklearn', 'preprocessing'],
    estimatedBlocks: 5,
  },
  {
    id: 'tpl-ml-regression',
    name: 'ML Regression',
    description: 'Load data, preprocess, select features, train a regression model, and evaluate.',
    category: WORKFLOW_CATEGORY.ML_REGRESSION,
    command:
      'Load CSV, preprocess with feature selection, train LinearRegression, and evaluate with R-squared and RMSE',
    tags: ['regression', 'linear-regression', 'sklearn', 'feature-selection'],
    estimatedBlocks: 5,
  },
  {
    id: 'tpl-nlp',
    name: 'NLP Pipeline',
    description: 'Load text data, clean, tokenize, vectorize, train a model, and evaluate.',
    category: WORKFLOW_CATEGORY.NLP,
    command:
      'Load text data, clean and tokenize, vectorize with TF-IDF, train Naive Bayes classifier, and evaluate',
    tags: ['nlp', 'text', 'tfidf', 'tokenize', 'naive-bayes'],
    estimatedBlocks: 6,
  },
  {
    id: 'tpl-data-cleaning',
    name: 'Data Cleaning',
    description: 'Load data, handle nulls, detect outliers, cast types, and export clean data.',
    category: WORKFLOW_CATEGORY.DATA_CLEANING,
    command:
      'Load CSV, handle null values, detect and remove outliers, cast column types, and export cleaned data',
    tags: ['cleaning', 'nulls', 'outliers', 'preprocessing'],
    estimatedBlocks: 5,
  },
  {
    id: 'tpl-time-series',
    name: 'Time Series',
    description:
      'Load time series data, resample, engineer features, train a model, forecast, and plot.',
    category: WORKFLOW_CATEGORY.TIME_SERIES,
    command:
      'Load time series CSV, resample to daily frequency, create lag features, train ARIMA model, forecast 30 days, and plot results',
    tags: ['time-series', 'forecast', 'arima', 'resample'],
    estimatedBlocks: 6,
  },
] as const;

// ============================================================
//  Helpers
// ============================================================

/** Get templates filtered by category. */
export const getTemplatesByCategory = (category: WorkflowCategory): readonly WorkflowTemplate[] =>
  WORKFLOW_TEMPLATES.filter((t) => t.category === category);

/** Search templates by name, description, or tags. */
export const searchTemplates = (query: string): readonly WorkflowTemplate[] => {
  const queryLower = query.toLowerCase();
  return WORKFLOW_TEMPLATES.filter(
    (t) =>
      t.name.toLowerCase().includes(queryLower) ||
      t.description.toLowerCase().includes(queryLower) ||
      t.tags.some((tag) => tag.includes(queryLower)),
  );
};

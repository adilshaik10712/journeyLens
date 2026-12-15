# JourneyLens — AI-Powered Customer Journey Friction Detection & Recovery Assistant

JourneyLens is a full-stack e-commerce analytics, machine learning, and NLP recovery application backed by SQLite.

## Architecture

- **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS + Recharts interactive dashboard across 9 operational modules and a full Customer Journey Profile drawer.
- **Backend (`server.ts`, `server/`)**: Express API server managing SQLite (`data/journeylens.db` via Node's built-in `node:sqlite`), CSV preprocessing, ML training/evaluation, TF-IDF NLP feedback analysis, and optional server-side Gemini draft refinement.
- **ML & NLP Pipeline (`server/ml/`)**:
  - `abandonmentModel.ts`: Stratified 80/20 train/test split with zero-leakage standardization, supporting **Random Forest** (Gini impurity decision trees) and **Logistic Regression** (L2-regularized gradient descent), reporting Accuracy, Precision, Recall, F1, Confusion Matrix, and Feature Importance.
  - `nlp.ts`: TF-IDF vectorizer + cosine-similarity category classifier, weighted keyword extraction, and sentiment scoring.
  - `frictionEngine.ts`: Explainable multi-signal detector across all 8 e-commerce friction categories.
  - `recoveryEngine.ts`: Human-in-the-loop recovery action playbooks and copyable message drafts.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

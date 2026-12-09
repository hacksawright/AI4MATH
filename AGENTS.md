# Repository Guidelines

## Project Structure

- `frontend/src/` contains the React and TypeScript teacher interface. `Upload.tsx` handles page selection and ordering, `Review.tsx` handles OCR review and editing, and `api.ts` defines the API client and response types.
- `backend/src/main/java/vn/ai4math/` contains the Spring Boot API, MySQL persistence, OCR worker, and server-sent events. Database initialization and application settings live in `backend/src/main/resources/`.
- `notebooks/ai4math_ocr.ipynb` runs the OCR service on Kaggle. `docs/` holds project images and presentations.

## Build and Run Locally

Use Java 17 or newer, Maven, MySQL 8, and Node 22.12+ or 24. Follow `README.md` to initialize MySQL and start the Kaggle notebook. Copy `backend/.env.example` to `backend/.env` and set the database credentials, `OCR_URL`, and matching `OCR_API_KEY`. Keep local credentials and uploaded images out of Git.

- In `backend/`, run `mvn spring-boot:run` to start the API on `127.0.0.1:8081` and `mvn package` to compile and package it.
- In `frontend/`, run `npm ci` to install locked dependencies, `npm run dev` to serve the UI on `localhost:5173` with the `/api` proxy, and `npm run build` to type-check and bundle the frontend.

## Coding Style

Use two-space indentation in TypeScript and four spaces in Java. Use PascalCase for React components and Java classes, and camelCase for methods and local variables. Preserve the API’s snake_case JSON fields and keep `api.ts` aligned with backend responses. Keep teacher-facing strings in Vietnamese. Frontend validation uses the TypeScript compiler through `npm run build`.

## Testing

The repository has no automated test suite or coverage threshold. Run both build commands before submitting changes. For workflow changes, upload and reorder multiple pages, watch OCR status update, edit a result, and verify the UTF-8 export follows page order. For retry changes, verify that retrying a failed page preserves teacher edits.

## Commits and Pull Requests

Keep commit subjects short and specific. Recent history uses `feature:`, as in `feature: OCR handwrite`. In pull requests, summarize the change, list verification steps and results, and link related issues when available. Include screenshots for visible UI changes and describe any configuration or schema changes.

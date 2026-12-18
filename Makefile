.PHONY: install prepare demo test
install:
	uv sync --locked
	cd web && pnpm install --frozen-lockfile && pnpm build
prepare:
	uv run python -c "from pathlib import Path; from drift.forcing import prepare; prepare(Path('data/regional.nc'),grid='regional')"
demo:
	uv run --offline --frozen uvicorn drift.api:create_app --factory --host 127.0.0.1 --port 8000
test:
	uv run pytest -q
	cd web && pnpm exec vitest run

.PHONY: all format lint test tests integration_tests help check_imports check_version

all: help

TEST_FILE ?= tests/unit_tests/
integration_test integration_tests: TEST_FILE = tests/integration_tests/

# unit tests are run with --disable-socket to prevent network calls
test tests:
	uv run --group test pytest --disable-socket --allow-unix-socket $(TEST_FILE)

# integration tests need HOPSCOTCH_API_KEY and network access
integration_test integration_tests:
	uv run --group test --group test_integration pytest -v --tb=short -n auto $(TEST_FILE)

PYTHON_FILES=.
MYPY_CACHE=.mypy_cache
lint_package: PYTHON_FILES=langchain_hopscotch
lint_tests: PYTHON_FILES=tests
lint_tests: MYPY_CACHE=.mypy_cache_test

lint lint_package lint_tests:
	./scripts/lint_imports.sh
	uv run --all-groups ruff check $(PYTHON_FILES)
	uv run --all-groups ruff format $(PYTHON_FILES) --diff
	mkdir -p $(MYPY_CACHE) && uv run --all-groups mypy $(PYTHON_FILES) --cache-dir $(MYPY_CACHE)

format:
	uv run --all-groups ruff format $(PYTHON_FILES)
	uv run --all-groups ruff check --fix $(PYTHON_FILES)

check_imports: $(shell find langchain_hopscotch -name '*.py')
	uv run --all-groups python ./scripts/check_imports.py $^

check_version:
	uv run python ./scripts/check_version.py

help:
	@echo 'check_imports                - check imports'
	@echo 'check_version                - validate version consistency'
	@echo 'format                       - run code formatters'
	@echo 'lint                         - run linters'
	@echo 'test                         - run unit tests'
	@echo 'integration_tests            - run integration tests (needs HOPSCOTCH_API_KEY)'

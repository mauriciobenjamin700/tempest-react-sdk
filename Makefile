# Makefile — release automation for tempest-react-sdk (npm)
#
# Usage:
#   make help                       # lista todos os alvos
#   make releases                   # mostra histórico (a partir das git tags)
#   make validate                   # roda typecheck + lint + format-check + test + build + pack dry-run
#   make release TAG=0.1.1          # branch + bump + validate + commit + push + PR (sem tag)
#   make release TAG=0.1.1 DRY_RUN=1
#   make release-tag TAG=0.1.1      # depois do merge: build + smokes + npm publish + tag + GitHub Release
#   make release-tag TAG=0.1.1 DRY_RUN=1
#   make docs-deploy                # builda o site da main e o empurra para a gh-pages
#
# Variáveis aceitas:
#   TAG              número de versão sem prefixo (ex.: 0.1.1)
#   DRY_RUN=1        release: cria branch + commits locais, sem push nem PR
#                    release-tag: guard + build + smokes + publish --dry-run, sem tag
#                    docs-deploy: build + conferências, sem push
#   REF=<sha>        release-tag: commit a publicar, quando a main já andou de versão
#   BACKPORT_LINES=  release-tag: linha de backport aberta nesta run (ex.: release-0.75)
#   SKIP_VALIDATE=1  pula passo de validação (lint/typecheck/build)
#   BASE_BRANCH=...  branch alvo do PR (default: main)

SHELL        := /bin/bash
.SHELLFLAGS  := -eu -o pipefail -c
.DEFAULT_GOAL := help

TAG           ?=
DRY_RUN       ?= 0
SKIP_VALIDATE ?= 0
BASE_BRANCH   ?= main
REF           ?=
BACKPORT_LINES ?=

RELEASES_FILE  := RELEASES.md
VERSION_FILES  := package.json package-lock.json

# ---------------------------------------------------------------------------
# Help
# ---------------------------------------------------------------------------

.PHONY: help
help: ## Mostra esta ajuda
	@printf "Uso: make <alvo> [TAG=0.1.1] [DRY_RUN=1] [SKIP_VALIDATE=1] [BASE_BRANCH=main]\n\n"
	@printf "Alvos:\n"
	@awk 'BEGIN{FS=":.*?## "} /^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

# ---------------------------------------------------------------------------
# Histórico de releases (lê das git tags — fonte da verdade)
# ---------------------------------------------------------------------------

.PHONY: releases last-release releases-md releases-sync releases-sync-dry releases-check

releases: ## Lista todas as tags de release (mais recentes primeiro)
	@printf "\n=== tempest-react-sdk (npm) ===\n"
	@git tag -l "v*.*.*" --sort=-v:refname | sed 's/^/  /' | grep . || echo "  (nenhuma tag ainda)"
	@printf "\n"

last-release: ## Mostra última tag publicada
	@git tag -l "v*.*.*" --sort=-v:refname | head -n 1 | grep . || echo "(nenhuma)"

releases-md: ## (Re)gera RELEASES.md a partir das git tags
	@{ \
	  printf "# Histórico de releases\n\n"; \
	  printf "_Gerado automaticamente por \`make releases-md\` a partir das git tags._\n\n"; \
	  printf "## tempest-react-sdk (npm)\n\n"; \
	  rows=$$(git for-each-ref --sort=-v:refname --format='| %(refname:short) | %(creatordate:short) | %(objectname:short) |' 'refs/tags/v*.*.*' 2>/dev/null || true); \
	  if [ -n "$$rows" ]; then \
	    printf "| Tag | Data | Commit |\n| --- | ---- | ------ |\n%s\n" "$$rows"; \
	  else \
	    printf "_Nenhuma release publicada ainda._\n"; \
	  fi; \
	} > $(RELEASES_FILE)
	@echo "✓ $(RELEASES_FILE) atualizado"

releases-check: ## Compara git tags × versões no npm × GitHub Releases
	@printf "\n%-12s %-8s %-8s %s\n" "TAG" "NPM" "RELEASE" "STATUS"
	@name=$$(node -p "require('./package.json').name"); \
	npm_versions=$$(npm view $$name versions --json 2>/dev/null | tr -d '[]", ' | tr '\n' ' '); \
	gh_releases=$$(gh release list --limit 200 --json tagName --jq '.[].tagName' 2>/dev/null | tr '\n' ' '); \
	for tag in $$(git tag -l "v*.*.*" --sort=-v:refname); do \
	  v=$${tag#v}; \
	  case " $$npm_versions " in *" $$v "*) n="ok";; *) n="FALTA";; esac; \
	  case " $$gh_releases " in *" $$tag "*) r="ok";; *) r="FALTA";; esac; \
	  if [ "$$n" = "ok" ] && [ "$$r" = "ok" ]; then s="sincronizado"; else s="DESSINCRONIZADO"; fi; \
	  printf "%-12s %-8s %-8s %s\n" "$$tag" "$$n" "$$r" "$$s"; \
	done; \
	printf "\n"

releases-sync: ## Cria os GitHub Releases faltantes para as git tags existentes
	@./scripts/sync-github-releases.sh

releases-sync-dry: ## Mostra quais GitHub Releases faltam, sem criar nada
	@DRY_RUN=1 ./scripts/sync-github-releases.sh

# ---------------------------------------------------------------------------
# Bump de versão nos arquivos-fonte
# ---------------------------------------------------------------------------

.PHONY: bump

bump: _require-tag ## Atualiza versão em package.json + package-lock.json (use TAG=0.1.1)
	@npm version $(TAG) --no-git-tag-version --allow-same-version >/dev/null
	@echo "✓ tempest-react-sdk bumped → $(TAG)"

# ---------------------------------------------------------------------------
# Validação local. Sem GitHub Actions desde 2026-11-13 (a CI já não testava
# desde 2026-10-26): `make check` é o gate de merge e de release, e
# `scripts/check.sh` é a lista de passos.
# ---------------------------------------------------------------------------

.PHONY: validate check test-matrix install clean

install: ## npm ci (instala deps do lockfile)
	npm ci

clean: ## Remove dist/ e coverage/
	rm -rf dist coverage

check: ## Todo gate antes de merge/release: validate + ícones + cobertura + size-limit + gallery + smokes + e2e (~6 min)
	./scripts/check.sh

# A CI rodava a suíte em node 22 e 24. A máquina local roda o node que tiver
# (24 no `make check`); este alvo repete a suíte no 22, baixado sob demanda pelo
# npx, sem trocar o node do sistema.
merge-queue: ## Mergeia PRs paralelos um por vez (merge da main + conflitos + budgets + make check): make merge-queue PRS="651:../wt-651:fix/x"
	@test -n "$(PRS)" || { echo 'uso: make merge-queue PRS="<pr>:<worktree>:<branch> ..."'; exit 2; }
	./scripts/merge-queue.sh $(PRS)

test-matrix: ## Suíte no node 22 (o check roda no node local)
	npx -y -p node@22 node node_modules/vitest/vitest.mjs run

validate: ## typecheck + lint + format-check + test + build + pack dry-run (subconjunto rápido do check)
	npm ci
	npm run typecheck
	npm run lint
	npm run format:check
	npm run test:run
	npm run build
	npm pack --dry-run

# ---------------------------------------------------------------------------
# Release pipeline
# ---------------------------------------------------------------------------

.PHONY: release release-tag

release: _require-tag ## Abre o PR de release, sem taggear: make release TAG=0.1.1
	@DRY_RUN=$(DRY_RUN) SKIP_VALIDATE=$(SKIP_VALIDATE) BASE_BRANCH=$(BASE_BRANCH) \
	  ./scripts/release.sh "$(TAG)"

release-tag: _require-tag ## Depois do merge: guard + build + smokes + npm publish + tag + GitHub Release: make release-tag TAG=0.1.1
	@DRY_RUN=$(DRY_RUN) BASE_BRANCH=$(BASE_BRANCH) REF=$(REF) BACKPORT_LINES="$(BACKPORT_LINES)" \
	  ./scripts/release-tag.sh "$(TAG)"

# ---------------------------------------------------------------------------
# Publish: só pelo make release-tag, que leva o guard de ref, o build e os smokes
# da árvore taggeada, o read-back do registry e o GitHub Release (#532).
# ---------------------------------------------------------------------------

.PHONY: publish publish-dry

publish-dry: ## Roda npm publish --dry-run (não publica)
	npm publish --dry-run --access public

publish: ## Recusa: publicar é só pelo make release-tag, depois do merge do PR de release
	@echo "ERROR: publicar fora do release-tag pula o guard de tag, a conferência com a main, os"
	@echo "       smokes do tarball, o read-back do registry e o GitHub Release. Use:"
	@echo "       make release TAG=X.Y.Z, merge do PR, make release-tag TAG=X.Y.Z."
	@echo "       Veja docs/release.md."
	@exit 1

# ---------------------------------------------------------------------------
# Pacotes de modelo (models/<nome>): bytes do Hugging Face numa revisão fixa
# ---------------------------------------------------------------------------

.PHONY: model-pack

model-pack: ## Baixa e confere (sha256) o models/$(MODEL) e mostra o tarball: make model-pack MODEL=whisper-base
	@test -n "$(MODEL)" || { echo "ERROR: informe MODEL=<pasta em models/>, ex.: MODEL=whisper-base"; exit 1; }
	node scripts/fetch-model-package.mjs models/$(MODEL)
	cd models/$(MODEL) && npm pack --dry-run

# ---------------------------------------------------------------------------
# Docs: site MkDocs na gh-pages, buildado na máquina local (sem GitHub Actions)
# ---------------------------------------------------------------------------

.PHONY: docs-deploy

docs-deploy: ## Builda o site da origin/main (strict, venv descartável, requirements com hash) e o empurra para a gh-pages
	@DRY_RUN=$(DRY_RUN) ./scripts/docs-deploy.sh

# ---------------------------------------------------------------------------
# Guards (uso interno)
# ---------------------------------------------------------------------------

.PHONY: _require-tag

_require-tag:
	@test -n "$(TAG)" || { echo "ERROR: TAG é obrigatório (ex.: TAG=0.1.1)"; exit 1; }
	@echo "$(TAG)" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]+([.-][a-zA-Z0-9]+)*$$' || \
	  { echo "ERROR: TAG inválido '$(TAG)' — esperado formato semver (ex.: 0.1.1, 1.0.0-rc1)"; exit 1; }

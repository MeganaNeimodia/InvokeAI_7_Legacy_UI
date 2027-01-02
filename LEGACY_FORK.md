# Legacy interface fork

InvokeAI with the 6.x interface (`invokeai/frontend/webv1`) as the default. The backend is the upstream release, plus a
workaround for AMD GPUs on Windows. Everything lives on the branch `legacy-ui`.

Commands are PowerShell, run from the repository folder unless noted.

## Start

Always pass `--root`, and never point this fork at the database of another installation: upgrades of the database can't
be undone.

```powershell
.venv\Scripts\invokeai-web.exe --root "C:\Invokeai7\legacy fork\root"
```

- The old interface is the default. `--web-new` serves the v7 interface.
- `--web-legacy` is accepted too, so older start scripts keep working.

Settings that work on a Ryzen AI Max+ (Radeon 8060S), in `invokeai.yaml` in the root folder:

```yaml
force_tiled_decode: true          # SDXL runs out of memory in VAE decode without it
rocm_aotriton_experimental: on    # much faster; set to auto if images come out black
```

To use the models of another installation, scan its `models` folder in the model manager with **In-place install** on.
With it off, InvokeAI moves the files out of that folder, and the other installation loses them.

## Set up and build

Needs [uv](https://docs.astral.sh/uv/) and Node.js. `pnpm` must be version 10; Corepack provides it.

```powershell
corepack enable --install-directory "C:\Invokeai7\legacy fork\.tools" pnpm
$env:PATH = "C:\Invokeai7\legacy fork\.tools;$env:PATH"
```

Python packages. The `rocm` extra lists kernels for every AMD GPU, so skip the ones this machine doesn't have:

```powershell
$skip = Select-String -Path pyproject.toml -Pattern '"((?:amd-torch|amd-torchvision|rocm-sdk)-device-gfx[\w-]+)==' |
  ForEach-Object { $_.Matches[0].Groups[1].Value } | Sort-Object -Unique |
  Where-Object { $_ -notmatch 'gfx1151$|gfx115x$' } | ForEach-Object { '--no-install-package'; $_ }
uv sync --locked --python 3.12 --extra rocm --extra test @skip
```

### Nvidia cards (untested)

Nobody has run this fork on an Nvidia card yet. It should work: the backend fixes are only active with ROCm on Windows.
Use this command for the Python packages instead of the one above; the other steps are the same.

```powershell
uv sync --locked --python 3.12 --extra cuda
```

- It needs driver 580 or newer and a GTX 16, RTX 20 or later card. GTX 10 and older don't work with this PyTorch build.
- Skip the `invokeai.yaml` settings above. `rocm_aotriton_experimental` has no effect on Nvidia, and
  `force_tiled_decode` is only needed if VAE decode runs out of memory.

### Build the interfaces

`pnpm build` in `webv1` also runs its checks and tests:

```powershell
Push-Location invokeai\frontend\webv1; pnpm install --frozen-lockfile; pnpm build; Pop-Location
Push-Location invokeai\frontend\web; pnpm install --frozen-lockfile; pnpm exec vite build; Pop-Location
```

A wheel, after building both interfaces:

```powershell
uv build --wheel
```

## Update to a new InvokeAI release

Merge release tags only, never `main`. Replace `v7.0.3` with the new tag and `v7.0.2` with the one before it.

1. Get the release and merge it. Merging adds the release's changes on top of this branch.

   ```powershell
   git fetch upstream --tags
   git merge v7.0.3
   ```

   If Git reports conflicts, `git merge --abort` returns to the state before.
2. See what changed in the API. Look for removed operations, removed fields, and newly required fields:

   ```powershell
   git diff v7.0.2 v7.0.3 -- invokeai/frontend/api/openapi.json
   ```

3. Repeat "Set up and build". Type errors in `webv1` show where the old interface no longer matches the API.
4. Back up the root folder, start the fork, and generate one test image per model family.

## Differences from upstream

| Area | Files |
| --- | --- |
| Old interface, with usernames, newer model types and the second text encoder of Anima-3.8B | `invokeai/frontend/webv1` |
| Vector layers and path editing in the old interface, from upstream commit `6b6bdbd8b6` (6.14.3) | `invokeai/frontend/webv1/src/features/controlLayers` |
| Wildcards in prompts (`__name__`) in the old interface | `invokeai/frontend/webv1/src/features/dynamicPrompts` |
| Control layers for FLUX.2 [dev], Qwen Image and Krea-2 in the old interface | `invokeai/frontend/webv1/src/features/controlLayers/store`, `invokeai/frontend/webv1/src/features/nodes/util/graph/generation/addControlAdapters.ts` |
| FLUX.3, MiniMax H3-Image, MOSS-Image and Qwen-Image-2.1 in the old interface | `buildFlux3Graph.ts`, `buildMiniMaxH3ImageGraph.ts`, `buildMossImageGraph.ts`, `buildQwenImage21Graph.ts`, `addGenerationMode.ts` and `addTransformerLoRAs.ts` in `invokeai/frontend/webv1/src/features/nodes/util/graph/generation`, `invokeai/frontend/webv1/src/features/parameters/util/standaloneComponents.ts` |
| Interface switch | `invokeai/frontend/cli/arg_parser.py`, `invokeai/app/api/frontend.py`, `invokeai/app/api_app.py` |
| README shown on GitHub (the upstream `README.md` is unchanged) | `.github/README.md`, `.github/readme/legacy-ui` |
| Packaging | `pyproject.toml`, `scripts/build_wheel.sh`, `Makefile`, `.gitignore` |
| BatchNorm on Windows + ROCm ([ROCm/TheRock#9206](https://github.com/ROCm/TheRock/issues/9206)) | `invokeai/backend/util/rocm_batch_norm.py`, `invokeai/app/util/startup_utils.py`, `invokeai/app/invocations/infill.py`, and `execution_device` in the model loader |

The old interface can't generate with LTX-2. It lists that model in the model manager; use `--web-new` to generate
with it. FLUX.3, MiniMax H3-Image, MOSS-Image and Qwen-Image-2.1 make and edit images, with LoRAs; reference images and
regional guidance still need `--web-new`.

[MiniMax H3-Image's licence](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE) excludes the European Union,
the United Kingdom, South Korea and the United States, for the model and for its images. Keep its images out of this
repository, which is visible there. It needs the int8 files: InvokeAI refuses the smaller nvfp4 and w4a8 ones.

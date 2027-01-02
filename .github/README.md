# InvokeAI 7 with the old interface back

InvokeAI 7.0.2 dropped the 6.x interface. This fork brings it back on top of the 7.0.2 backend, teaches it features that only the new interface had, and fixes an AMD crash on Windows.

**Unofficial personal fork, not affiliated with the Invoke team.** The original project is [invoke-ai/InvokeAI](https://github.com/invoke-ai/InvokeAI), and its [README](../README.md) is still in this repository.

[Install](#install) · [Setup and update guide](../LEGACY_FORK.md) · [What still needs the new interface](#what-still-needs-the-new-interface)

<img src="readme/legacy-ui/interface.jpg" alt="The 6.x interface running on InvokeAI 7.0.2: prompt and model settings on the left, the canvas with a generated silver car in a snowy sunset on the right" width="870">

## Control layers work with the new models

A control layer keeps the shape of one picture and lets the prompt decide the rest. FLUX.2 [dev] and Qwen Image use ControlNets, Krea-2 uses a Control LoRA.

| Edge map | Qwen Image, ControlNet Union | Qwen Image, InstantX |
| :---: | :---: | :---: |
| <img src="readme/legacy-ui/map-edges.jpg" alt="White edges of a car on a road, on black" width="280"> | <img src="readme/legacy-ui/qwen.jpg" alt="Silver car on a snowy road at sunset" width="280"> | <img src="readme/legacy-ui/instantx.jpg" alt="Blue car on a desert road" width="280"> |
| **Depth map** | **Krea-2 Turbo, Control LoRA** | **FLUX.2 [dev], ControlNet Union** |
| <img src="readme/legacy-ui/map-depth.jpg" alt="Grey depth map of the same car" width="280"> | <img src="readme/legacy-ui/krea2.jpg" alt="White vintage car in a neon-lit street at night" width="280"> | <img src="readme/legacy-ui/flux2.jpg" alt="Purple car on a coastal road with palm trees" width="280"> |

InstantX needs a higher weight with Qwen Image 2512, about 1.5 to 2. Here it was 1.75.

With an inpaint mask, only the masked area changes:

| Before | After masking the car |
| :---: | :---: |
| <img src="readme/legacy-ui/qwen.jpg" alt="Silver car on a snowy road" width="380"> | <img src="readme/legacy-ui/inpaint.jpg" alt="The same scene with a bright orange car" width="380"> |

## Wildcards

Write `__name__` in a prompt and InvokeAI fills in a value from your own list. Use every value once, or the new random mode, which draws one for each image. Lists can be created, edited, imported and exported.

`photo of a __colour__ car on a country road`

<img src="readme/legacy-ui/wildcards.jpg" alt="Four generated cars: red, green, yellow and red" width="870">

## Anima 2.9B and 3.8B

The 7.x backend reads all 40 blocks of Anima 2.9B, where 6.14 assumed 28 and produced artifacts. For Anima 3.8B, the old interface gained a field for the second text encoder it needs, Qwen3.5 4B.

| Anima 2.9B | Anima 3.8B, same prompt |
| :---: | :---: |
| <img src="readme/legacy-ui/anima29.jpg" alt="Illustration of a traveler in a yellow raincoat below a red lighthouse" width="380"> | <img src="readme/legacy-ui/anima38.jpg" alt="Flat illustration of a red lighthouse and a traveler on a green cliff" width="380"> |

## FLUX.3, Qwen-Image-2.1, MOSS-Image and MiniMax H3-Image

All four make images from text, edit images on the canvas (image-to-image, inpainting and outpainting), and accept LoRAs. Pick the model, and the matching VAE and text encoder are filled in if they are installed. This is the same prompt as above:

| FLUX.3 Klein, 16 steps | Qwen-Image-2.1 Turbo, 8 steps |
| :---: | :---: |
| <img src="readme/legacy-ui/flux3.jpg" alt="Illustration of a traveler in a yellow raincoat on a stone path to a red lighthouse" width="380"> | <img src="readme/legacy-ui/qwen21.jpg" alt="Illustration of a traveler with a backpack on a green cliff, looking at a red lighthouse" width="380"> |
| **MOSS-Image SFT, 50 steps** | **MOSS-Image SFT, JSON layout, 20 steps** |
| <img src="readme/legacy-ui/moss.jpg" alt="Illustration of a traveler with a hat and backpack on a path to a distant red lighthouse" width="380"> | <img src="readme/legacy-ui/moss-layout.jpg" alt="Travel poster with the title LEGACY COAST above a red lighthouse on a cliff" width="380"> |

Editing starts from the MOSS-Image picture above:

| FLUX.3 Klein, inpainting: a windmill replaces the lighthouse | Qwen-Image-2.1 Turbo, outpainting: 256 px added on every side |
| :---: | :---: |
| <img src="readme/legacy-ui/flux3-inpaint.jpg" alt="The traveler on the path, now with a white windmill on the cliff" width="380"> | <img src="readme/legacy-ui/qwen21-outpaint.jpg" alt="The same scene with more sea, sky and meadow around it" width="380"> |

Inpainting and image-to-image work well with all four. For outpainting, use Qwen-Image-2.1 or MOSS-Image: FLUX.3 left visible seams, and MiniMax H3-Image a visible frame. Qwen-Image-2.1 Turbo needs a high strength for image-to-image; at 0.7 it hardly changed the picture.

MOSS-Image also reads a layout: paste JSON as the prompt to say which text and objects go where. Text follows its box closely, objects more loosely.

MiniMax H3-Image has no sample here, because [its licence](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE) doesn't allow the model or its images to be used or shown in the European Union, the United Kingdom, South Korea or the United States. Check it before you download the model, about 50 GB. It always takes 6 steps and works at 2048 × 2048 or more; smaller images are made larger and scaled down.

Reference images and regional guidance [still need the new interface](#what-still-needs-the-new-interface) for these four.

## More changes

- **Vector layers:** draw and edit paths on the canvas. InvokeAI 6.14.3 introduced this, but the copy of the old interface shipped with 7.0.1 lacked it. The original work is by Valeri Che.
- **AMD graphics on Windows:** AMD's MIOpen library can't compile BatchNorm kernels there, which broke filters such as Normal Map and the LaMa infill. Inference now uses PyTorch's own kernel, and LaMa runs on the CPU.
- **Accounts and login:** the 7.0.2 server uses usernames and rejects the fields the old interface sent. Login, first setup, user management and profiles work again.
- **Both interfaces in one install:** the old one is the default. Start with `--web-new` to get the v7 interface.
- **Clear reasons:** unsupported pairs, such as a control layer with FLUX.2 Klein or Qwen Image Edit, stop Invoke and say why.

## The same prompts with SDXL

SDXL is still among the fastest models here, and its control layers work too. This checkpoint, novaKemonoXL, paints an illustration even when the prompt asks for a photo, and its edge adapter keeps the shape less strictly.

| SDXL | SDXL, edges | SDXL, depth | SDXL, depth |
| :---: | :---: | :---: | :---: |
| <img src="readme/legacy-ui/sdxl-lighthouse.jpg" alt="Detailed illustration of a traveler and a lighthouse" width="210"> | <img src="readme/legacy-ui/sdxl-qwen.jpg" alt="Illustrated silver car in snow" width="210"> | <img src="readme/legacy-ui/sdxl-krea2.jpg" alt="Illustrated car in a neon-lit street" width="210"> | <img src="readme/legacy-ui/sdxl-flux2.jpg" alt="Illustrated purple car by the sea" width="210"> |
| **Anima 2.9B** | **Qwen Image, edges** | **Krea-2 Turbo, depth** | **FLUX.2 [dev], depth** |
| <img src="readme/legacy-ui/anima29.jpg" alt="Anima 2.9B result" width="210"> | <img src="readme/legacy-ui/qwen.jpg" alt="Qwen Image result" width="210"> | <img src="readme/legacy-ui/krea2.jpg" alt="Krea-2 result" width="210"> | <img src="readme/legacy-ui/flux2.jpg" alt="FLUX.2 result" width="210"> |

## Times on a laptop AMD chip

One 1024 × 1024 image on a Ryzen AI Max+ 388 with Radeon 8060S and 32 GB of graphics memory, in minutes and seconds.

| Model | Steps | Time |
| --- | ---: | ---: |
| SDXL with edge control, already loaded | 30 | 0:25 |
| Z-Image Turbo, already loaded | 8 | ~0:25 |
| SDXL with depth control, already loaded | 30 | 0:32 |
| SDXL | 30 | 0:36 |
| FLUX.3 Klein, inpainting | 16 | 0:58 |
| Qwen-Image-2.1 Turbo | 8 | 1:06 |
| Qwen-Image-2.1 Turbo, inpainting | 8 | 1:08 |
| FLUX.3 Klein | 16 | 1:12 |
| Krea-2 Turbo with depth control | 8 | 1:38 |
| Anima 2.9B | 30 | 2:00 |
| Anima 3.8B | 30 | ~2:10 |
| MiniMax H3-Image | 6 | 2:29 |
| MOSS-Image SFT, already loaded | 20 | 2:32 |
| MiniMax H3-Image, inpainting | 6 | 3:02 |
| FLUX.3 Klein, outpainting to 1536 × 1536, already loaded | 16 | 3:17 |
| MOSS-Image SFT, inpainting | 20 | 3:19 |
| Qwen Image 2512, inpainting | 20 | ~4:45 |
| Qwen Image 2512, InstantX | 20 | ~5:00 |
| Qwen Image 2512, ControlNet Union | 20 | ~5:05 |
| Qwen-Image-2.1 Turbo, outpainting to 1536 × 1536, already loaded | 8 | 5:48 |
| MOSS-Image SFT | 50 | 6:57 |
| FLUX.2 [dev] with depth control | 20 | ~8:20 |
| MOSS-Image SFT, outpainting to 1536 × 1536, already loaded | 20 | 9:49 |

Single runs on mains power. Times marked ~ are estimates: those tests ran on battery, and the times are reduced by about 40%. Two of them were repeated on mains power and took 25% and 37% less. Unless noted, times include loading whatever was not in memory yet. FLUX.2, Qwen Image 2512 and Krea-2 used Q4_K_M files, FLUX.3 a Q8_0 file, and Qwen-Image-2.1, MOSS-Image and MiniMax H3-Image int8 files.

Not tested on a GPU yet: vector layers, LoRAs with FLUX.3, Qwen-Image-2.1, MOSS-Image and MiniMax H3-Image, outpainting with the new controls, and inpainting with the FLUX.2 or Krea-2 controls.

## What still needs the new interface

The old interface lists **LTX-2** but can't generate with it. **FLUX.3, Qwen-Image-2.1, MOSS-Image and MiniMax H3-Image** make and edit images, but reference images and regional guidance aren't available for them. Start with `--web-new` for all of this.

## Install

You need Git, [uv](https://docs.astral.sh/uv/), Node.js and pnpm 10.

```powershell
git clone -b legacy-ui https://github.com/MeganaNeimodia/InvokeAI_7_Legacy_UI.git
cd InvokeAI_7_Legacy_UI
```

Then follow [LEGACY_FORK.md](../LEGACY_FORK.md) for the Python packages and the interface build, and start it with your own root folder:

```powershell
.venv\Scripts\invokeai-web.exe --root "C:\invoke-legacy-root"
```

- **Use a separate root folder.** Database upgrades can't be undone, so don't point this at an existing InvokeAI install.
- **To share models with another install,** scan its folder with **In-place install** on. Otherwise the files are moved.
- **Nvidia cards:** this should work but is untested. The guide has [a separate install command](../LEGACY_FORK.md#nvidia-cards-untested). It needs a GTX 16, RTX 20 or later card.
- **Other AMD cards:** the guide's Python step is written for a Radeon 8060S. Other cards need a different package selection.

## Credits and license

InvokeAI is made by the [Invoke team and its contributors](https://github.com/invoke-ai/InvokeAI). This fork is based on v7.0.2 and keeps the [Apache 2.0 license](../LICENSE). The example pictures were generated with this fork while testing it.

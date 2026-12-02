# Pixel campus artwork

Created for Yanzhihong Hu's existing Jekyll website on 2026-09-26 with the built-in imagegen tool. No framework, routes, biography data, or deployment workflow were replaced.

## Current assets (screenshot-led revision)

- `atlanta-campus-rpg.webp`: 1448 × 1086. Newly generated pixel neighborhood, with Tech Tower, an Atlanta skyline, outlined trees and tiled paths. Rendered at its full aspect ratio on mobile, without landmark cropping.
- `yanzhihong-rpg-portrait.webp`: 1254 × 1254. More simplified, coarser pixel portrait drawn from the same original photograph; head and neck only.
- `campus-tiles.svg`: original sparse paving seams and small grass clusters, used as a low-contrast background mask. No texture is drawn over text.
- Observed in the owner's three supplied screenshots: overhead RPG town views, outlined tree canopies, muted green/blue/cream colors, gray tiled paths and dark information boxes with stepped pale borders.
- Design choices for this site: a coherent imagined Georgia Tech / Atlanta neighborhood, separate readable biography panel, sage portrait background and sparse page texture. The scene mixes a raised town-map view with skyline depth; it is not a copy of the reference map or a geographic reconstruction.
- Artwork is generated raster illustration, not a CSS filter. Encoding to WebP does not alter the composition. Requested logical grid and color counts below describe the art direction, not measured output counts.

## Interface refinement (2026-10-15)

No new generated illustration was made in this pass; the scene and portrait above remain the artwork.

- `yanzhihong-rpg-portrait-64.webp`: 64 × 64, lossless, about 3.5 KiB. **Derived from** `yanzhihong-rpg-portrait.webp`, not newly drawn: the source sits on a regular 64 × 64 cell grid (≈19.6 px per cell), so each cell's center was sampled (median of the central 40 % of the cell) with Pillow and saved with `cwebp -lossless`. The homepage shows it at 96 px (80 px on phones) with `image-rendering: pixelated`, which keeps cell edges crisp instead of blurring a 1254 px image down. The 1254 px original is preserved unchanged.
- `neighborhood-sprites.svg`: original code-drawn page texture (384 × 320 tile) on a 4 px grid — three grass tufts, two small flowers and a few paving stones, at half opacity in the site palette (`--color-green`, `--color-green-deep`, `--color-stone`, `--color-accent`, `--color-ink`). Static, decorative, hidden in print. Reading areas keep opaque backgrounds, so no sprite sits under text. It replaces `campus-tiles.svg` as the active texture; that file is preserved.
- Interface details (dialogue-box frames, name-plate tab, menu cursor, continue arrow, map legend keys, paving-stone separators) are CSS, not images.

## Earlier assets (preserved)

- `atlanta-tech-dusk.webp`: 1536 × 1024; approximately 333 KiB. Original generated pixel illustration, compressed to WebP. Atlanta skyline, Georgia Tech Tech Tower, trees, a campus path and warm lamplight. This is an imagined composition, **not a reconstruction of an actual geographic viewpoint**.
- `yanzhihong-pixel-portrait.webp`: 1254 × 1254; approximately 72 KiB. Original pixel portrait redrawn from `images/Profile-editorial.webp`. Keeps the center-parted black hair, thick black glasses, face shape, expression and subtle facial hair. Head and neck only: the reference does not establish clothing, so no outfit or full-body persona was invented.
- Original profile and gallery photographs are preserved. Images are generated artwork, not photographs with a CSS mosaic filter. No image filter is applied to the page or body text. WebP conversion changes encoding only.

- `sparse-texture.svg`: original code-drawn decorative tile (256 × 224), using a few small square clusters. Its mask takes its color from theme variables; it is static, contains no personal information, and is hidden for printing.

## References and rights

- Tech Tower: [Mistercontributer, Tech Tower Building - 11 (2023)](https://commons.wikimedia.org/wiki/File:Tech_Tower_Building_-_11.jpg), **CC0 1.0**. Reference for red brick wings, pyramidal roof, cream trim, arched central window and TECH sign.
- Atlanta: [Bank of America Plaza official brochure](https://www.bankofamericaplaza.com/wp-content/uploads/2023/12/CPGroup-BankofAmericaPlaza-Atlanta-Brochure.pdf), cover photograph, publisher CP Group / Bank of America Plaza. No reuse license stated; used for architectural observation only. Neither the brochure, its photography, nor its text is distributed with the website. The scene is newly synthesized and does not reproduce its layout.
- Identity: existing user-provided `images/Profile-editorial.webp`; retained with the original repository's provenance.
- [Instagram reference](https://www.instagram.com/p/DdJdhatGzlg/): the initial fetch failed, so the first iteration used the requested dusk fallback. The owner subsequently supplied three screenshots, now the primary visual reference. Reference screenshots are not redistributed or hotlinked by the website.
- Pixelify Sans: [Google Fonts source](https://github.com/google/fonts/tree/main/ofl/pixelifysans), Copyright 2021 The Pixelify Sans Project Authors; **SIL Open Font License 1.1**, bundled in `assets/type/OFL.txt`. Self-hosted, no third-party font requests. Body text uses installed system fonts with Chinese fallbacks.

Generated illustrations are delivered as project assets; no claim is made that generation guarantees exclusive copyright. Reference photographs are not hotlinked or copied into production assets.

## Generation prompts

### Current RPG scene

Use case: stylized-concept. Create a NEW original Atlanta / Georgia Tech campus scene in the exact broad visual language of the THREE USER SCREENSHOTS just provided: a quiet top-down 2D 16-bit RPG town map, orthographic three-quarter overhead view, flat tiled surfaces, outlined round clustered tree canopies, very clearly drawn chunky sprites, restrained muted greens, gray pavement, cream and brick buildings, blue-gray roofs. The recent images include an older detailed sunset campus painting and a real face photo: the older painting is ONLY a reference for landmark identities and the photo is NOT needed for this scene; do NOT use that painterly sunset style. The screenshot style is primary. Scene: imaginary campus neighborhood with Georgia Tech's recognizable Tech Tower at upper-right/center, red brick wide symmetrical wings, cream window edging, large central arched window, narrow square tower topped by pointed pyramidal teal roof and small TECH sign. At the far upper edge of map, a small Atlanta city district containing the recognizable stepped slender Bank of America Plaza with gold pyramid/needle crown and a nearby green-pointed-roof tower. Maintain one coherent top-down town-map perspective. Broad pale gray campus brick walkway winds through lower central plaza, surrounding green lawns, 4 to 6 generously spaced trees with large outlined layered round green canopies, a bench, restrained old-fashioned lampposts, low redbrick walls; asphalt road and curb at left and bottom map edges. Simple pleasant everyday campus feel. NO people because user clothing is not established. NO other city's landmarks. Sparse objects, clean tiling and LARGE readable forms, no noisy texture. Intended as homepage hero artwork, 4:3 landscape 1536x1152. Deliberate coarse pixel art as though drawn on a 256x192 grid then nearest-neighbor enlarged, 20-28 flat colors, black-green outline pixels, no smooth gradients, no realistic rendering, no painterly textures, no dither noise, no CRT filter or scan lines. No Instagram interface, no UI, no dialogue box, no numbers, no logo, no speech text; only tiny TECH architectural letters allowed. Keep the full Tech Tower roof and all landmark silhouettes inside frame. New imagined arrangement, not a real geographic reconstruction.

### Current RPG portrait

Redraw this actual person as a simple chunky 16-bit RPG portrait icon. Identity: center-parted black hair with long sides, thick black rounded glasses, oval face, neutral relaxed expression and subtle stubble from provided reference. HEAD AND NECK ONLY, no clothes, no invented body or accessories. Square front-facing head icon, generous margins. Strong dark outlines, very coarse clearly visible square clusters as if drawn on 48x48 pixel grid and enlarged nearest neighbor. Only 12-16 flat colors. Muted peach skin, blue-black hair, flat muted sage background. No photographic detail, no smooth shading or gradients, no grain, no dither, no text, no frame. Consistent with a quiet top-down 2D pixel RPG town with chunky outlined green trees and gray brick paving. Preserve identity but simplify greatly into classic RPG portrait sprite.

Tool: built-in `imagegen` (not the API/CLI fallback).

### Scene

Use case: stylized-concept. Create a polished original pixel-art illustration asset for a personal academic homepage, landscape 3:2, 1536x1024. Input 1 is architectural reference ONLY for Georgia Tech Tech Tower: preserve red brick broad wings, central square tower with tall teal pyramidal roof, gold finial, cream window trim, large arched central window, TECH letters just below roof. Input 2 is architectural reference ONLY for Atlanta skyline, especially Bank of America Plaza's slender stepped shaft, illuminated open lattice gold pyramid and needle, plus nearby pointed green roof towers. Do not copy the photo composition or any brochure text. Scene: quiet dusk campus walk, foreground paved path curving from bottom center to Tech Tower at right-middle, dark green trees framing sides, one warm gold campus lamppost at left foreground, low brick edging and bench. Distant Atlanta skyline on left behind campus trees, Tech Tower in middle-right, ample layered dusk sky. Artistic imagined composition, not geographic reconstruction. No people. Genuine intentional low-resolution pixel illustration on a coherent roughly 384x256 grid enlarged with nearest-neighbor, crisp stair-step edges and restrained cluster shading; NOT a photo mosaic or blurry painting. Restrained palette 24-32 colors: slate blue #202b3d sky, muted blue lavender clouds, a narrow muted peach dusk horizon, brick reds, dark forest greens, warm cream lit windows, amber lamp pools. Quiet contemplative independent hip-hop album-cover composition, relaxed and human, not cyberpunk. Clear foreground/midground/background depth, coherent warm light from left. No border, no UI, no captions, no watermarks, no text except authentic TECH sign. Keep all key buildings comfortably within margins so full image can be displayed.

### Portrait

Use case: identity-preserve / stylized-concept. Create a square pixel-art portrait for the personal website of the person in the reference photo. Reference is the identity source, not optional inspiration. Preserve recognizable middle-parted slightly long black hair, thick black rounded glasses with wide temples, oval face and chin, subtle facial stubble, neutral relaxed expression, skin tone. Head and neck portrait only cropped at base of neck just as photo; do NOT invent outfit, body, accessories or headphones. Center full hair and face within square with generous 12% margin, face seen straight on. Background flat slate blue #243143. Style carefully hand-clustered low resolution pixel art on a roughly 96x96 logical grid, hard stair-stepped silhouettes, only 16-24 colors, zero blur or anti-aliased photographic texture, no random mosaic filter. Match a quiet dusk pixel campus scene: muted peach skin, deep navy-black hair, warm amber light gently from upper left, subtle cooler right-side shadow. Maintain face proportions, not chibi, not caricature. No text, border, watermark, UI. Render square 1024x1024.

The generator returned a 1254 × 1254 portrait. Grid and palette instructions describe the requested style, not a measured count of the generated pixels/colors.

## Derived web photo (2026-12-02)

- `images/profile-avatar-96.webp`: header avatar. A square crop (x 6–1116, y 145–1255) of the original `images/Profile-editorial.webp` showing the whole head, resized to 96 × 96 (Lanczos, WebP quality 88). The plain cream backdrop connected to the image edges was made transparent (flood fill within a colour distance of 34 from the sampled backdrop, edge eroded 2px and softened), so the dark header shows behind the head. Face and hair are not retouched or filtered; the original file is unchanged. The header shows it as a 32px circle.

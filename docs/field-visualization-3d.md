# Field visualization in Crops and Crop Recommendation

The main Crops screen, recommendation screen and `/field-visualization/[fieldId]` use `FieldVisualization`. Crops displays the currently selected field. The component loads the registered field boundary, zones, current crop assignments and crop records from the authenticated API. Recommendations never change the rendered crop or write to the field.

`geometry.ts` projects GPS points to local metres. The field, zones and excluded areas retain their recorded polygons. Three.js draws an irregular flat shape with holes. No elevation data exists in the current API. The SVG fallback uses the same polygons when WebGL is unavailable. A missing boundary produces no invented geometry.

Only crops with current `planted` status generate plants. Planned and harvested entries, including `historical_crops`, do not. If no current crop is recorded, the zone is shown as unknown. Plant positions are illustrative and deterministic, clipped to their zones and excluded areas. The plant size is enlarged by a bounded factor of 1.5 to 5 for field-wide viewing; it is not a measured plant height or position. Each zone renders one visual representation of its current crop.

## Rendering and performance

- Every crop is one generated plant (`botanicalModel`), instanced across the zone. High quality uses a finer mesh; low quality uses a coarser one. A high-quality garden targets at most 2,200 plants, and a low-quality garden 800, with at most 600 in one zone.
- The plant comes from a local botanical profile (`botanicalProfiles.ts`): scientific name first, then the common name. Known crops such as tomato, corn, wheat, lettuce and onion have a detailed shape. Any other matched profile uses its growth form, size and colours. A crop with no profile uses a generic broadleaf. Nothing is downloaded at runtime.
- Selecting a zone in the list under the map outlines that same zone on the field. The old separate zone list inside the 3D card is gone.
- A board is drawn only when it has a saved latitude and longitude. A board without a position stays in the device list and is not given a guessed point.
- A home garden with no drawn boundary shows a short message instead of an invented field, both here and on the digital twin. Any other garden without a boundary asks for the outline.
- Web rendering is on demand while wind is off. Device pixel ratio is capped at 1.5, antialiasing is disabled and the renderer requests a high-performance GPU. Wind is off by default. When enabled at high quality, a frame monitor can lower quality after sustained slow rendering.
- The budgets cap instance counts, not guaranteed frame time. Performance still depends on the device GPU, browser and field shape.

## Digital twin

The dashboard shows the same garden live, between the devices card and the weather card. Soil colour is a brown scale from dry to wet. Plants are the same generated models as Crops, scaled by how far the crop has grown. Wind bends them; calm air leaves them still. Thirst leans a plant. The button under the map, "the next 3 days", opens `/twin-forecast`, which plays today and the next three days on its own.

The forecast prefers `GET /api/v1/fields/{id}/twin-forecast`. If that route is missing, the app estimates the same soil balance locally. A reading older than 72 hours is ignored.

Placing a board is a step after Wi-Fi and before saving it. The tap must fall inside the boundary and outside holes. A home garden without a boundary skips the map and saves the board with no position.

Existing databases need the two columns in `backend/migrations/20261215_device_position.sql`. New installs already create them in `migrations.sql`.

## Verification

`geometry.test.ts` checks GPS projection, irregular boundaries, assignments, deterministic placement, excluded areas, scale bounds, FAO matching, non-planted statuses and a sensor with or without coordinates. The Crops screen test checks the current field, the shared zone highlight and that recommendations stay on the crop card. Twin tests cover the live card, the forecast screen, wind, soil colour, a home garden and a placed sensor. Backend tests cover the soil balance, the forecast route and rejecting a board placed outside the field.

Drawing the crops does not need a schema change. Saving where a board sits does: `devices.lat` and `devices.lon`.

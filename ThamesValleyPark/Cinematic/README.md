# Thames Valley Park cinematic

[**Download the 1080p film**](https://github.com/guygregory/tvp-astra/releases/download/v1.3.0/Thames-Valley-Park-1080p.mp4) · [ProRes editing master](https://github.com/guygregory/tvp-astra/releases/download/v1.3.0/Thames-Valley-Park-1080p-ProRes-HQ.mov) · [Download the smaller preview](https://media.githubusercontent.com/media/guygregory/tvp-astra/main/ThamesValleyPark/Cinematic/Thames-Valley-Park-Preview.mp4) · [Open the interactive tour](https://tvp.guygregory.com/)

The 45-second film follows nine cameras around the campus. Blender Cycles rendered the 1,080 frames at 1920 × 1080. A separate pass adds the fountain spray, reflections and ripples. Both HD downloads run at 24 fps with 48 kHz stereo sound.

The playback MP4 uses H.264 video and AAC audio with nine named chapters. The editing master uses 10-bit ProRes 422 HQ video and 24-bit PCM audio. Both carry the original *Synergy in Motion* soundtrack.

![The nine camera shots, from the roundabout sign to the lake](Thames-Valley-Park-HD-Shots.png)

The tour starts on the freestanding sign at the roundabout. All five buildings come into view at 5 seconds. The suspended Building 1 sign has its own shot at 15 seconds. Building 5 remains available in Explore.

The [timing sheet](Thames-Valley-Park-Scene-Times.csv) gives the exact cuts in seconds, milliseconds and frames. The [Audacity labels](Thames-Valley-Park-Audacity-Labels.txt) mark the same nine regions from the start of the soundtrack. The opening screen sits outside the 45-second edit.

## Film editions

[v1.3.0](https://github.com/guygregory/tvp-astra/releases/tag/v1.3.0) removes flashes from the steel railings on Building 4 in shot 2 (00:05.000–00:10.000). All 120 frames were rendered again using the original camera path and [Reading skyline](Horizon/README.md). The other eight shots and the full soundtrack carry over from v1.2.0.

To inspect the finish in Blender 4.5, open the packed model and run [rail_finish.py](rail_finish.py) in the Scripting workspace. It sets the render range to frames 121–240 and applies a brushed finish to the railings in memory. The film uses eight samples per pixel across the full frame and a separate pass over Building 4 at twice the linear resolution with 24 samples per pixel. The web viewer and packed model are unchanged.

[v1.2.0](https://github.com/guygregory/tvp-astra/releases/tag/v1.2.0) replaces the repeating dark line on the roads with fine asphalt grain. Shots 1, 3, 5 and 7 were rendered again. Both formats reuse shots 2, 4, 6, 8 and 9 and the full soundtrack from v1.1.0. The camera moves and cut times are unchanged.

In [v1.1.0](https://github.com/guygregory/tvp-astra/releases/tag/v1.1.0), the grass around the entrance sign is green in the opening shot and across the lake in shot 8. Shots 2, 8 and 9 show the [surrounding landscape](Horizon/README.md) with local terrain, rooftops and tree lines. Both formats retain the original video from 10.000 to 35.000 seconds and all 45 seconds of audio without re-encoding.

[The original edition](https://github.com/guygregory/tvp-astra/releases/tag/v1.0.0) shows the dry summer lawn and the earlier skyline. The smaller 768 × 432 MP4 is a timing preview made with the earlier web geometry. It follows the same nine shots and cut times.

See the [project credits and sources](../../README.md#sources-and-scope).

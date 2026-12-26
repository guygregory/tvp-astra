"""Create the two sizes of the six Cycles bookmark renders used by Pages."""
from pathlib import Path
from PIL import Image, ImageOps
import sys

def thumbnails(directory):
    output=Path(__file__).resolve().parents[2]/'docs'/'assets'
    for i in range(1,7):
        with Image.open(directory/f'view{i}.png') as frame:
            im=frame.convert('RGB')
            im.save(output/f'view{i}.webp',method=6,quality=90 if i<3 else 86)
            tile=ImageOps.fit(im,(320,180),method=Image.Resampling.LANCZOS)
            tile.save(output/f'thumb{i}.webp',method=6,quality=87)
            if i==2:
                card=ImageOps.fit(im,(1200,630),method=Image.Resampling.LANCZOS)
                card.save(output/'reading.jpg',quality=91,progressive=True,optimize=True)
            print(i,im.size,flush=True)
    if (directory/'view7.png').is_file():
        with Image.open(directory/'view7.png') as overview:
            im=overview.convert('RGB')
            im.thumbnail((1560,925),Image.Resampling.LANCZOS)
            im.save(output/'overview.webp',method=6,quality=87)
if __name__=='__main__':
    thumbnails(Path(sys.argv[1] if len(sys.argv)>1 else '../Renders/Bookmarks'))

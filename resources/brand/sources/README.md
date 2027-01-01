# How the logo was made

These are the scripts that drew the 2027 logo, as they were. Nobody maintains them. The masters to use are the SVG files in the folder above.

`trace.py` read the shapes of the old logo from its picture into `pieces.json`. `final.py` is the last step: it makes `final.json`, which holds the outlines of the final logo. The other scripts are the rounds before it, and `final.py` imports some of them.

To run it, copy this folder to a temporary place, because the scripts write drafts beside them. Then make the folders `root/project/logos/`, install `shapely`, `numpy`, `pillow`, `potracer`, `uharfbuzz` and `fonttools`, and run `python final.py`. It takes about 40 seconds and gives the same `final.json`.

The letters begin with the font Righteous, by Brian J. Bonislawsky (Astigmatic), under the SIL Open Font License 1.1. Its file is `ttf/righteous.ttf`, and its license is `ttf/OFL.txt`.

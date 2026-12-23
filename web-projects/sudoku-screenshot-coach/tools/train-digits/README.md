# Train the digit network

These scripts make `vision/digitWeights.js`. The page never runs them. You need
them only to teach the reader a new kind of digit.

You need [Bun](https://bun.sh), Node with npm, and Python 3 with `numpy`,
`pillow`, `fonttools`, `brotli` and `jax`. Run the commands from the project folder.

1. Get the digits: free typefaces from Fontsource, and handwritten digits from the
   `mnist` package. Install any number of `@fontsource/...` families.

   ```bash
   mkdir -p /tmp/digits && cd /tmp/digits && npm init -y && npm i --ignore-scripts mnist @fontsource/roboto @fontsource/lora
   ```

2. Draw every digit once.

   ```bash
   python tools/train-digits/renderGlyphs.py /tmp/digits /tmp/digits
   ```

3. Spoil the digits the way a camera does. Use another seed for more samples. The
   `check` samples use typefaces and hands that the network never trains on.

   ```bash
   bun tools/train-digits/makeSamples.js /tmp/digits 225000 1 train
   ```

   ```bash
   bun tools/train-digits/makeSamples.js /tmp/digits 12000 9 check
   ```

4. Train. This takes about five minutes on four processor cores.

   ```bash
   python tools/train-digits/train.py /tmp/digits vision/digitWeights.js 10
   ```

5. Run `bun test`, then try real photos on the page. The number that `train.py`
   prints is not the number to judge by: its samples are harder than a real photo.

The network in the repository learned from 57 families, listed in
`families.txt`, and about 9,000 handwritten digits.

**Train again after any change to how a cell is cut** (`cropCell`, `levelCell`,
`splitCell`, `readCell` in `vision/digits.js`). The samples go through that code.

Sources: the typefaces carry the SIL Open Font License, the Ubuntu Font License or
the Apache License. The handwriting is MNIST, by Yann LeCun and Corinna Cortes
(CC BY-SA 3.0). None of them is in this repository, only the trained numbers.

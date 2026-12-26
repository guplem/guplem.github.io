# 0001. Flatten with a Coons patch in rectified space, and detect with no library

## Context

Photos of paper show perspective, and the paper is often curved. A four-corner transform cannot fix a curved edge.
OpenCV in the browser is several megabytes, and the repository has no build step (root ADR 0002).

## Decision

- Remove the perspective first, from the four corners.
- Then fill the rectangle with a Coons patch: a surface blended from the four edge curves.
- Write the border detection and the glare reduction in plain JavaScript, in a Web Worker.

## Consequences

- Straight edges give an exact perspective result. Curved edges bend the patch smoothly.
- A fold in the middle of a page stays, because only the edges drive the surface.
- Detection fails on low contrast. The editor is the main tool, and detection is a first guess.

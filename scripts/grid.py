"""Convert the bundled upstream map palette to tile IDs before prepare-routes.ts."""
import cv2 as cv
import numpy as np
from pathlib import Path
Path("build").mkdir(exist_ok=True)
for name in ["Europe","World"]:
    grid=cv.imread("resources/maps/"+name+".png",cv.IMREAD_GRAYSCALE)
    _,tiles=np.unique(grid,return_inverse=True)
    tiles.astype("uint8").tofile("build/"+name+".raw")

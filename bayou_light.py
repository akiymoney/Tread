"""BaYou-Light: the small model that runs on the phone. Lanes and vehicles in one look.

The server never looks with it. It only hands the file to the signed-in owner's phone (/api/light). Same file rules as the
others: fetched once from the storage next to the lane model, and its sha256 must match. Newest first.
"""
import bayou_lx

# (name, file, sha256, how sure it must be to draw a box: chosen on its practice photos)
VERSIONS = [
    ("BaYou Light V1", "BaYou-Light-V1.onnx", "27230937ff937bc6f9be5b4c1aa826e05e587ef49e8caa7b0157e27352e57284", 0.45),
]


def file():
    """(path, name, how sure) of the newest one we can reach. Raises bayou_lx.ModelError."""
    if not VERSIONS:
        raise bayou_lx.ModelError("model_not_found", "no BaYou-Light yet")
    path, name = bayou_lx.find([v[:3] for v in VERSIONS])
    return path, name, next(v[3] for v in VERSIONS if v[0] == name)

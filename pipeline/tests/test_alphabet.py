import json

import cv2
import numpy as np
import pytest

from qsl_lex.alphabet import main, overlap, read_classes, trace


def picture(*boxes):
    """A 50 x 50 image with white boxes, each given as left, top, right, bottom."""
    image = np.zeros((50, 50), dtype=np.uint8)
    for left, top, right, bottom in boxes:
        image[top:bottom, left:right] = 255
    return image


TALL = (5, 2, 17, 48)
SHAPES = {
    "А": [picture(TALL), picture((5, 3, 17, 48))],
    # Nearly the same outline as А, but on the other side: images are mirrored at random.
    "Қ": [picture((33, 4, 45, 48)), picture((33, 5, 45, 48))],
    "О": [picture((0, 20, 50, 30)), picture((0, 21, 50, 30))],
}


@pytest.fixture
def qazsl(tmp_path):
    rows = ["class_id,label"]
    for number, (label, images) in enumerate({**SHAPES, "nothing": [picture()]}.items()):
        rows.append(f'{number},"{label}"')
        folder = tmp_path / "gestures_png" / str(number)
        folder.mkdir(parents=True)
        for position, image in enumerate(images):
            cv2.imwrite(str(folder / f"{position}.png"), image)
    (tmp_path / "classes.csv").write_text("\n".join(rows), encoding="utf-8")
    return tmp_path


def test_writes_letters_in_alphabet_order_with_the_closest_first(qazsl, tmp_path):
    out = tmp_path / "alphabet.json"
    assert main([str(qazsl), str(out)]) == 0
    result = json.loads(out.read_text(encoding="utf-8"))
    assert [entry["letter"] for entry in result["letters"]] == ["А", "Қ", "О"]
    assert [entry["moves"] for entry in result["letters"]] == [False, True, False]
    assert "Ё" in result["missing"] and len(result["missing"]) == 39
    first = result["letters"][0]
    assert first["images"] == 2
    assert first["nearest"][0][0] == "Қ"
    # Two images of one letter: 45 of 46 rows are shared. A match with itself does not count.
    assert first["own"] == pytest.approx(45 / 46, abs=0.001)


def test_overlap_ignores_the_direction_of_the_hand():
    shape = picture(TALL)[None] > 0
    assert overlap(shape, shape[:, :, ::-1])[0, 0] == 1
    assert overlap(shape, picture((20, 0, 30, 50))[None] > 0)[0, 0] == 0


def test_trace_keeps_a_real_hole_and_drops_specks():
    ring = picture((5, 5, 45, 45))
    ring[15:35, 15:35] = 0
    speck = ring.copy()
    speck[8:10, 8:10] = 0
    assert trace(ring > 0).count("M") == 2
    assert trace(speck > 0).count("M") == 2


def test_an_unknown_label_is_an_error(tmp_path):
    (tmp_path / "classes.csv").write_text("class_id,label\n0,Q\n", encoding="utf-8")
    with pytest.raises(ValueError, match="not Kazakh letters: Q"):
        read_classes(tmp_path)

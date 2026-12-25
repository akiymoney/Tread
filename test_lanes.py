import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lanes

def road(lb=0.30, rb=0.68):
    img = np.full((360, 640, 3), 60, np.uint8)
    ys = np.arange(0.62, 1.01, 0.01)
    for bottom in (lb, rb):
        xs = lanes._side_x(bottom, 0.5, 0.0, ys)
        for x, y in zip(xs, ys):
            img[int(y*359)-2:int(y*359)+3, int(x*639)-2:int(x*639)+3] = 255
    return img

def test_both_sides_of_centre():
    r = lanes.detect_lanes(road(), [])
    sides = {l['side']: l for l in r['lanes']}
    assert set(sides) == {'left', 'right'}, r
    assert sides['left']['bottom_x'] < 0.5 < sides['right']['bottom_x']
    assert all(len(p) == 3 for l in r['lanes'] for p in l['points'])

def test_blank_no_paint():
    r = lanes.detect_lanes(np.full((360, 640, 3), 60, np.uint8), [])
    assert r['lanes'] == []

def test_candidates_respect_zone_width():
    # zone+width limits already force lb<0.5<rb
    img = road(0.55, 0.85)
    r = lanes.detect_lanes(img, [])
    for l in r['lanes']:
        assert (l['bottom_x'] < 0.5) == (l['side'] == 'left')

def test_env_switch():
    os.environ.pop('LANES_ENABLED', None); assert not lanes.lanes_enabled()
    os.environ['LANES_ENABLED'] = '1'; assert lanes.lanes_enabled()
    os.environ.pop('LANES_ENABLED', None)

if __name__ == '__main__':
    for n, f in sorted(dict(globals()).items()):
        if n.startswith('test_'): f(); print('ok', n)

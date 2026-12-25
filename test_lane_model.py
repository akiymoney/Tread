import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lane_model as lm

H, W = 360, 640
def mask_line(bottom, top=0.5, y0=0.55, y1=1.0, bend=0.0):
    m = np.zeros((H, W), bool)
    for y in np.arange(y0, y1, 0.005):
        t = (1-y)/(1-0.55)
        x = bottom + (top-bottom)*t + bend*np.sin(np.pi*t)
        m[int(y*(H-1))-2:int(y*(H-1))+3, int(x*(W-1))-2:int(x*(W-1))+3] = True
    return m

def test_seen_segments_curve_and_amber_extensions():
    st = lm.RebuildState()
    lanes = st.rebuild([mask_line(0.30, bend=-0.03, y0=0.65), mask_line(0.70, bend=-0.03, y0=0.65)], (H, W), 0)
    assert {l['side'] for l in lanes} == {'left','right'}
    for l in lanes:
        assert l['kind'] == 'seen'
        assert any(p[2] == 1 for p in l['points'])      # solid green paint
        assert l['points'][0][2] == 0 or l['points'][-1][2] == 0  # amber extension

def test_roi_excludes_outside():
    st = lm.RebuildState()
    far = mask_line(0.05, top=0.05)  # outside trapezoid
    assert st.rebuild([far], (H, W), 0) == []

def test_held_two_frames_then_inferred():
    st = lm.RebuildState()
    st.rebuild([mask_line(0.30), mask_line(0.70)], (H, W), 0)
    for i in (1, 2):
        lanes = st.rebuild([mask_line(0.70)], (H, W), i*1000)
        left = [l for l in lanes if l['side']=='left'][0]
        assert left['kind'] == 'held' and all(p[2]==0 for p in left['points'])
    lanes = st.rebuild([mask_line(0.70)], (H, W), 3000)
    left = [l for l in lanes if l['side']=='left'][0]
    assert left['kind'] == 'inferred' and all(p[2]==0 for p in left['points'])

def test_gap_clears_memory():
    st = lm.RebuildState()
    st.rebuild([mask_line(0.30), mask_line(0.70)], (H, W), 0)
    lanes = st.rebuild([mask_line(0.70)], (H, W), 5000)  # >=3s gap
    assert [l['side'] for l in lanes] == ['right']  # no held, no width to infer

def test_env_switch():
    os.environ.pop('LANE_MODEL_ENABLED', None); assert not lm.lane_model_enabled()
    os.environ['LANE_MODEL_ENABLED'] = '1'; assert lm.lane_model_enabled()
    os.environ.pop('LANE_MODEL_ENABLED', None)

if __name__ == '__main__':
    for n, f in sorted(dict(globals()).items()):
        if n.startswith('test_'): f(); print('ok', n)

def test_roi_side_env_default_040():
    os.environ.pop('LANE_ROI_SIDE', None); assert lm.roi_side() == 0.40
    os.environ['LANE_ROI_SIDE'] = '0.20'; assert lm.roi_side() == 0.20
    # bottom-left reach: 0.20 -> x=0.267, 0.40 -> x=0.20; top edge unchanged
    assert not lm._roi(H, W)[H-1, int(0.23*W)]
    assert lm._roi(H, W)[int(H/3), int(0.34*W)]
    os.environ['LANE_ROI_SIDE'] = '0.40'
    assert lm._roi(H, W)[H-1, int(0.23*W)]
    assert not lm._roi(H, W)[H-1, int(0.19*W)]
    os.environ.pop('LANE_ROI_SIDE', None)

def test_lane_classes_exclude_road_sign():
    assert 'road-sign-line' not in lm.LANE_CLASSES
    assert {'divider-line','dotted-line','double-line','solid-line'} == lm.LANE_CLASSES

if __name__ == '__main__':
    for n, f in sorted(dict(globals()).items()):
        if n.startswith('test_'): f(); print('ok', n)

def test_roi_side_env_default_040():
    os.environ.pop('LANE_ROI_SIDE', None); assert lm.roi_side() == 0.40
    os.environ['LANE_ROI_SIDE'] = '0.20'; assert lm.roi_side() == 0.20
    # bottom-left reach: 0.20 -> x=0.267, 0.40 -> x=0.20; top edge unchanged
    assert not lm._roi(H, W)[H-1, int(0.23*W)]
    assert lm._roi(H, W)[int(H/3), int(0.34*W)]
    os.environ['LANE_ROI_SIDE'] = '0.40'
    assert lm._roi(H, W)[H-1, int(0.23*W)]
    assert not lm._roi(H, W)[H-1, int(0.19*W)]
    os.environ.pop('LANE_ROI_SIDE', None)

def test_lane_classes_exclude_road_sign():
    assert 'road-sign-line' not in lm.LANE_CLASSES
    assert {'divider-line','dotted-line','double-line','solid-line'} == lm.LANE_CLASSES

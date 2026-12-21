# Align each sunset frame onto its daytime frame (homography from SIFT matches), so the light crossfade does not ghost.
import cv2, numpy as np, sys, os
root = os.path.join(os.path.dirname(__file__), '..', 'img')
for i in range(1, 8):
    day = cv2.imread(f'{root}/src/f{i}-day.png'); dusk = cv2.imread(f'{root}/src/f{i}-dusk.png')
    cl = cv2.createCLAHE(3.0, (8, 8))
    g1 = cl.apply(cv2.cvtColor(day, cv2.COLOR_BGR2GRAY)); g2 = cl.apply(cv2.cvtColor(dusk, cv2.COLOR_BGR2GRAY))
    sift = cv2.SIFT_create(6000)
    k1, d1 = sift.detectAndCompute(g1, None); k2, d2 = sift.detectAndCompute(g2, None)
    m = cv2.BFMatcher().knnMatch(d2, d1, k=2)
    good = [a for a, b in m if a.distance < .72 * b.distance]
    src = np.float32([k2[a.queryIdx].pt for a in good]); dst = np.float32([k1[a.trainIdx].pt for a in good])
    H, mask = cv2.findHomography(src, dst, cv2.RANSAC, 3.0)
    inl = int(mask.sum()) if mask is not None else 0
    h, w = day.shape[:2]
    corners = np.float32([[0, 0], [w, 0], [w, h], [0, h]]).reshape(-1, 1, 2)
    shift = np.abs(cv2.perspectiveTransform(corners, H) - corners).max() if H is not None else 0
    out = dusk
    if H is not None and inl > 120 and shift > 1.5:
        out = cv2.warpPerspective(dusk, H, (w, h), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
        cv2.imwrite(f'{root}/src/f{i}-dusk-aligned.png', out)
    cv2.imwrite(f'{root}/f{i}-dusk.jpg', out, [cv2.IMWRITE_JPEG_QUALITY, 86])
    print(f'f{i}: matches {len(good)} inliers {inl} max corner shift {shift:.1f}px', 'ALIGNED' if out is not dusk else '')

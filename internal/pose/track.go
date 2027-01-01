package pose

import "math"

// Both platforms sample a 192x144 grid. Packet bytes 0..4 hold mode,
// template X/Y and previous X/Y. Mode 0 searches for a unique magenta
// sticker, 1 follows it, 2 matches a fixed grayscale patch against a frame.
// A fixed reference avoids learning a new object during occlusion.
const tw, th = 192, 144
const pixels = tw * th

type Match struct {
	Found bool
	X, Y  float64
}

func found(x, y int) Match { return Match{true, (float64(x) + .5) / tw, (float64(y) + .5) / th} }
func TrackBar(b []byte) Match {
	if len(b) < 5 {
		return Match{}
	}
	mode, sx, sy, x, y := b[0], int(b[1]), int(b[2]), int(b[3]), int(b[4])
	b = b[5:]
	if mode < 2 && len(b) == pixels {
		// Connected components, rejecting cropped, elongated and ambiguous markers.
		mask := append([]byte(nil), b...)
		var hit Match
		for i, v := range mask {
			if v == 0 {
				continue
			}
			q := []int{i}
			mask[i] = 0
			left, right, top, bottom, ax, ay := tw, 0, th, 0, 0, 0
			for j := 0; j < len(q); j++ {
				n := q[j]
				col, row := n%tw, n/tw
				ax += col
				ay += row
				left = min(left, col)
				right = max(right, col)
				top = min(top, row)
				bottom = max(bottom, row)
				for _, p := range []int{n - 1, n + 1, n - tw, n + tw} {
					if p >= 0 && p < pixels && mask[p] != 0 && absInt(p%tw-col) <= 1 {
						mask[p] = 0
						q = append(q, p)
					}
				}
			}
			w, h := right-left+1, bottom-top+1
			if left == 0 || right == tw-1 || top == 0 || bottom == th-1 || len(q) < 9 || max(w, h) > 30 || max(w, h) > 3*min(w, h) || len(q)*3 < w*h {
				continue
			}
			cx, cy := (ax+len(q)/2)/len(q), (ay+len(q)/2)/len(q)
			if hit.Found || mode == 1 && (absInt(cx-x) > 20 || absInt(cy-y) > 20) {
				return Match{}
			}
			hit = found(cx, cy)
		}
		return hit
	}
	const radius = 6
	if mode != 2 || len(b) != 2*pixels || sx < radius || sy < radius || sx >= tw-radius || sy >= th-radius {
		return Match{}
	}
	// Zero-mean normalized correlation, tolerant of exposure changes.
	var ref [169]int
	var sum, sq int
	for k := range ref {
		v := int(b[(sy-radius+k/13)*tw+sx-radius+k%13])
		ref[k] = v
		sum += v
		sq += v * v
	}
	variance := 169*sq - sum*sum
	if variance < 169*169*14*14 {
		return Match{}
	}
	var scores [41][41]float64
	best, bx, by := 0., 0, 0
	for j := max(y-20, radius); j <= min(y+20, th-radius-1); j++ {
		for i := max(x-20, radius); i <= min(x+20, tw-radius-1); i++ {
			a, c, d := 0, 0, 0
			for k, v := range ref {
				p := int(b[pixels+(j-radius+k/13)*tw+i-radius+k%13])
				a += p
				c += p * p
				d += p * v
			}
			z := 169*c - a*a
			if z < 169*169*10*10 {
				continue
			}
			score := float64(169*d-sum*a) / math.Sqrt(float64(variance)*float64(z))
			scores[j-y+20][i-x+20] = score
			if score > best {
				best = score
				bx = i
				by = j
			}
		}
	}
	if best < .84 {
		return Match{}
	}
	for j, row := range scores {
		for i, v := range row {
			if v > best-.07 && (absInt(i+x-20-bx) > 4 || absInt(j+y-20-by) > 4) {
				return Match{}
			}
		}
	}
	return found(bx, by)
}
func absInt(n int) int {
	if n < 0 {
		return -n
	}
	return n
}

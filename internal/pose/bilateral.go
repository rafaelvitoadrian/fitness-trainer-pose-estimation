package pose

import (
	"math"
)

// Anatomical sides, independent of the preview mirror. Compare only angles
// from the same frame and dimension. These estimates never affect grades.
type JointPair struct {
	Joint, Mode             string
	Left, Right, Difference *float64
}

func jointAngle(f Frame, ratio float64, ids [3]int, side int) (*float64, *float64) {
	a, b, c := point(f, ids[0]+side), point(f, ids[1]+side), point(f, ids[2]+side)
	if a == nil || b == nil || c == nil || min(a[2], b[2], c[2]) < .65 {
		return nil, nil
	}
	u, v, x, y := (a[0]-b[0])*ratio, a[1]-b[1], (c[0]-b[0])*ratio, c[1]-b[1]
	p, q := math.Hypot(u, v), math.Hypot(x, y)
	if min(p, q) < .01 {
		return nil, nil
	}
	planar := round(math.Atan2(math.Abs(u*y-v*x), u*x+v*y) * 180 / math.Pi)
	if min(len(a), len(b), len(c)) < 4 {
		return &planar, nil
	}
	w, z := (a[3]-b[3])*ratio, (c[3]-b[3])*ratio
	if !(math.Abs(w) <= 2*p && math.Abs(z) <= 2*q) {
		return &planar, nil
	}
	dot := (u*x + v*y + w*z) / (math.Hypot(p, w) * math.Hypot(q, z))
	spatial := round(math.Acos(max(-1, min(1, dot))) * 180 / math.Pi)
	if math.Abs(spatial-planar) > 30 {
		return &planar, nil
	}
	return &planar, &spatial
}

func bilateral(f Frame, ratio float64) []JointPair {
	rows := make([]JointPair, 0, 4)
	for i, ids := range [][3]int{{23, 11, 13}, {11, 13, 15}, {11, 23, 25}, {23, 25, 27}} {
		l, ld := jointAngle(f, ratio, ids, 0)
		r, rd := jointAngle(f, ratio, ids, 1)
		row := JointPair{Joint: []string{"Bahu", "Siku", "Pinggul", "Lutut"}[i], Mode: "2D", Left: l, Right: r}
		if ld != nil && rd != nil {
			row.Mode = "3D"
			row.Left = ld
			row.Right = rd
		}
		// Match the whole degrees shown on both clients.
		if row.Left != nil {
			*row.Left = math.Round(*row.Left)
		}
		if row.Right != nil {
			*row.Right = math.Round(*row.Right)
		}
		if l != nil && r != nil {
			d := round(math.Abs(*row.Left - *row.Right))
			row.Difference = &d
		}
		rows = append(rows, row)
	}
	return rows
}

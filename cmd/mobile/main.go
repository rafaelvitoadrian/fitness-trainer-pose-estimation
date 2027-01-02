//go:build android && cgo

// Package main binds the web scorer to ART. Only byte arrays cross JNI.
package main

import "C"
import (
	"encoding/json"
	"gerak/internal/pose"
	"gerak/internal/training"
	"runtime/cgo"
	"unsafe"
)

func main() {}

func dispatch(op int, handle uintptr, data []byte) any {
	switch op {
	case 0:
		return pose.Rules
	case 1, 2:
		var q pose.Input
		if json.Unmarshal(data, &q) != nil {
			return nil
		}
		if op == 1 {
			result, err := q.Analyze()
			if err == nil {
				return result
			}
		} else {
			live, err := pose.NewSession(q.Request)
			if err == nil {
				if q.Coach {
					live.Configure(q.Calibrate, q.Goal)
					live.TrendOptions(q.Planned, q.MuteTrend)
				}
				return uintptr(cgo.NewHandle(live))
			}
		}
	case 3:
		var f pose.Frame
		if json.Unmarshal(data, &f) != nil {
			return nil
		}
		delta, err := cgo.Handle(handle).Value().(*pose.Session).Push(f)
		if err == nil {
			return delta
		}
	case 10:
		return pose.BenchmarkJSON(data)
	case 9:
		return pose.ReferenceJSON(data)
	case 8:
		return pose.TrackBar(data)
	case 7:
		return pose.ReadPath(data)
	case 6:
		return training.JSON(data)
	case 5:
		var m struct{ Times []float64 }
		if json.Unmarshal(data, &m) == nil {
			return pose.Model(m.Times)
		}
	case 4:
		cgo.Handle(handle).Delete()
		return true
	}
	return nil
}

//export score
func score(op C.int, handle C.longlong, ptr unsafe.Pointer, size C.int, length *C.int) unsafe.Pointer {
	out, err := json.Marshal(dispatch(int(op), uintptr(handle), C.GoBytes(ptr, size)))
	if err != nil {
		return nil
	}
	*length = C.int(len(out))
	return C.CBytes(out)
}

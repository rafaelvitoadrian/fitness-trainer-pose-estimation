//go:build android && cgo

// Package main binds the web scorer to ART. Only byte arrays cross JNI.
package main

import "C"
import (
	"encoding/json"
	"gerak/internal/pose"
	"runtime/cgo"
	"unsafe"
)

func main() {}

func dispatch(op int, handle uintptr, data []byte) any {
	switch op {
	case 0:
		return pose.Rules
	case 1, 2:
		var q pose.Request
		if json.Unmarshal(data, &q) != nil {
			return nil
		}
		if op == 1 {
			result, err := pose.Analyze(q)
			if err == nil {
				return result
			}
		} else {
			live, err := pose.NewSession(q)
			if err == nil {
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

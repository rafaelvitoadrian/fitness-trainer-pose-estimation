//go:build js && wasm

package main

import (
	"encoding/json"
	"gerak/internal/pose"
	"gerak/internal/training"
	"syscall/js"
)

func main() {
	b, _ := json.Marshal(pose.Rules)
	js.Global().Set("gerakRules", string(b))
	js.Global().Set("gerakAnalyze", js.FuncOf(func(_ js.Value, a []js.Value) any {
		var r pose.Input
		if len(a) != 1 || json.Unmarshal([]byte(a[0].String()), &r) != nil {
			return ""
		}
		out, e := r.Analyze()
		if e != nil {
			return ""
		}
		b, _ := json.Marshal(out)
		return string(b)
	}))
	js.Global().Set("gerakModel", js.FuncOf(func(_ js.Value, a []js.Value) any {
		var times []float64
		if len(a) == 1 {
			_ = json.Unmarshal([]byte(a[0].String()), &times)
		}
		return pose.Model(times)
	}))
	js.Global().Set("gerakBenchmark", js.FuncOf(func(_ js.Value, a []js.Value) any {
		if len(a) != 1 {
			return ""
		}
		return pose.BenchmarkJSON([]byte(a[0].String()))
	}))
	js.Global().Set("gerakReference", js.FuncOf(func(_ js.Value, a []js.Value) any {
		if len(a) != 1 {
			return "null"
		}
		data, _ := json.Marshal(pose.ReferenceJSON([]byte(a[0].String())))
		return string(data)
	}))
	js.Global().Set("gerakTraining", js.FuncOf(func(_ js.Value, a []js.Value) any {
		if len(a) != 1 {
			return "null"
		}
		data, _ := json.Marshal(training.JSON([]byte(a[0].String())))
		return string(data)
	}))
	js.Global().Set("gerakPath", js.FuncOf(func(_ js.Value, a []js.Value) any {
		if len(a) != 1 {
			return "null"
		}
		data, _ := json.Marshal(pose.ReadPath([]byte(a[0].String())))
		return string(data)
	}))
	js.Global().Set("gerakTrack", js.FuncOf(func(_ js.Value, a []js.Value) any {
		if len(a) != 1 || a[0].Length() > 55301 {
			return "null"
		}
		b := make([]byte, a[0].Length())
		js.CopyBytesToGo(b, a[0])
		out, _ := json.Marshal(pose.TrackBar(b))
		return string(out)
	}))
	var live *pose.Session
	js.Global().Set("gerakStart", js.FuncOf(func(_ js.Value, a []js.Value) any {
		if len(a) != 2 && len(a) != 4 && len(a) != 6 {
			return false
		}
		var err error
		live, err = pose.NewSession(pose.Request{Exercise: a[0].String(), Ratio: a[1].Float()})
		if err == nil && len(a) >= 4 {
			live.Configure(a[2].Bool(), a[3].Int())
			if len(a) == 6 {
				live.TrendOptions(a[4].Bool(), a[5].Bool())
			}
		}
		return err == nil
	}))
	js.Global().Set("gerakPush", js.FuncOf(func(_ js.Value, a []js.Value) any {
		var f pose.Frame
		if live == nil || len(a) != 1 || json.Unmarshal([]byte(a[0].String()), &f) != nil {
			return ""
		}
		delta, err := live.Push(f)
		if err != nil {
			return ""
		}
		b, _ := json.Marshal(delta)
		return string(b)
	}))
	select {}
}

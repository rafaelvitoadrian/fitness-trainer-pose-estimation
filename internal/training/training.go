// Package training is the shared, offline training journal projection. Clients
// supply local civil dates so DST, zone offsets and midnight agree with the UI.
package training

import (
	"encoding/json"
	"errors"
	"math"
	"sort"
	"time"

	"gerak/internal/pose"
)

type Plan struct {
	Focus  int              `json:"focus"`
	Level  int              `json:"level"`
	Days   []int            `json:"days"` // Monday = 0
	Custom map[int][]string `json:"custom"`
}
type Entry struct {
	ID, Day, Exercise string
	Date              int64
	Count, Sets, Goal int
	Score             *int
	Kg                float64
	Parts             map[string]int
	Qualified         bool
	Deleted, Example  bool
}
type Input struct {
	Today, Selected, Exercise string
	Window                    int
	Plan                      Plan
	Rows                      []Entry
}
type Target struct {
	BaseGoal, RecentDays int
	Adjustment           string

	ID, Name, Unit, Hint string
	Sets, Goal, Count    int
	Kg                   float64
	Increase             bool
}
type Day struct {
	Date, Label      string
	Number, Sessions int
	Planned          bool
}
type Group struct {
	ID, Name string
	Sessions int
	Moves    []string
}
type Badge struct {
	Title, Detail string
	Earned        bool
}
type Comparison struct {
	Name              string
	Current, Previous *int
}
type Record struct {
	Name, Day, ID string
	Value         float64
}
type Result struct {
	Coach                                                                   Coaching
	Week, Month                                                             []Day
	WeekLabel, MonthLabel, SelectedLabel, PreviousMonth, NextMonth, NextDay string
	Today, Selected, Exercise, Unit                                         string
	Window, Offset, ActiveDays, Total, Streak, Best, Weekly, Scheduled      int
	CurrentLabel, PreviousLabel                                             string
	CurrentCount, PreviousCount                                             int
	Targets                                                                 []Target
	Activity                                                                []Entry
	Groups                                                                  []Group
	Badges                                                                  []Badge
	Comparison                                                              []Comparison
	Records                                                                 []Record
}

var groups = []Group{
	{ID: "chest", Name: "Dada"}, {ID: "back", Name: "Punggung"}, {ID: "shoulders", Name: "Bahu"},
	{ID: "arms", Name: "Lengan"}, {ID: "core", Name: "Perut"}, {ID: "glutes", Name: "Bokong"},
	{ID: "quads", Name: "Paha depan"}, {ID: "hamstrings", Name: "Paha belakang"}, {ID: "calves", Name: "Betis"},
}
var muscles = map[string][]string{
	"squat": {"quads", "glutes", "hamstrings"}, "push_up": {"chest", "arms", "shoulders"},
	"deadlift": {"back", "glutes", "hamstrings"}, "plank": {"core", "shoulders"},
	"wall_sit": {"quads", "glutes"}, "bicep_curl": {"arms"}, "hammer_curl": {"arms"},
	"lunge": {"quads", "glutes", "hamstrings"}, "side_lunge": {"quads", "glutes"},
	"high_knees": {"core", "quads", "calves"}, "mountain_climber": {"core", "shoulders", "quads"},
	"jumping_jack": {"calves", "shoulders", "quads"}, "lateral_raise": {"shoulders"},
	"shoulder_press": {"shoulders", "arms"}, "tricep_dip": {"arms", "chest"},
	"glute_bridge": {"glutes", "hamstrings"}, "leg_raise": {"core"}, "calf_raise": {"calves"},
}
var programs = [][][]string{
	{{"squat", "push_up", "plank"}, {"lunge", "bicep_curl", "glute_bridge"}, {"jumping_jack", "shoulder_press", "leg_raise"}, {"wall_sit", "lateral_raise", "calf_raise"}},
	{{"squat", "shoulder_press", "bicep_curl"}, {"deadlift", "push_up", "plank"}, {"lunge", "hammer_curl", "glute_bridge"}, {"wall_sit", "tricep_dip", "calf_raise"}},
	{{"jumping_jack", "high_knees", "plank"}, {"side_lunge", "mountain_climber", "wall_sit"}, {"calf_raise", "squat", "leg_raise"}, {"jumping_jack", "push_up", "glute_bridge"}},
}
var weekdays = []string{"Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"}
var months = []string{"", "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"}
var rules = func() map[string]pose.Rule {
	m := map[string]pose.Rule{}
	for _, r := range pose.Rules {
		m[r.ID] = r
	}
	return m
}()

func key(t time.Time) string   { return t.Format(time.DateOnly) }
func weekday(t time.Time) int  { return (int(t.Weekday()) + 6) % 7 }
func label(t time.Time) string { return t.Format("2 ") + months[t.Month()] + t.Format(" 2006") }
func unit(id string) string {
	if rules[id].Mode == "hold" {
		return "dtk"
	}
	return "rep"
}

func buildTarget(id string, p Plan, rows []Entry, today time.Time) Target {
	t := Target{ID: id, Name: rules[id].Name, Unit: unit(id), Sets: 2 + p.Level, Goal: []int{8, 10, 12}[p.Level], Hint: "Mulai dengan gerakan terkendali."}
	if p.Focus == 1 {
		t.Goal -= 2
	} else if p.Focus == 2 {
		t.Goal += 4
	}
	if t.Unit == "dtk" {
		t.Goal = 15 + 10*p.Level + 5*(p.Focus/2)
	}
	t.BaseGoal = t.Goal
	t.Adjustment = "awal"
	var recent []Entry
	for _, r := range rows {
		if r.Exercise == id && r.Day >= key(today.AddDate(0, 0, -27)) && (len(recent) == 0 || r.Day != recent[0].Day) {
			recent = append(recent, r)
			if len(recent) == 2 {
				break
			}
		}
	}
	t.RecentDays = len(recent)
	if len(recent) == 0 {
		return t
	}
	last := recent[0]
	t.Kg = last.Kg
	// Persist a previously accepted increment, never silently raise load.
	limit := 16
	if t.Unit == "dtk" {
		limit = 45
	}
	step := 1
	if t.Unit == "dtk" {
		step = 5
	}
	floor := max(t.BaseGoal-step*2, (t.BaseGoal*3+3)/4)
	if t.Unit == "dtk" {
		floor = max(10, t.BaseGoal-5)
	}
	if last.Sets == t.Sets && last.Goal >= floor && last.Goal <= limit {
		t.Goal = last.Goal
	}
	t.Adjustment = "tetap"
	t.Hint = "Ulangi target sampai teknik konsisten."
	// Require separate days at the same workload. Do not infer a need
	// for recovery from one aborted session or from missing labels.
	if len(recent) == 2 {
		weak, missed, fault := true, true, true
		for _, r := range recent {
			if r.Score == nil || r.Kg != t.Kg || r.Goal != t.Goal || r.Sets != t.Sets {
				weak, missed, fault = false, false, false
				break
			}
			weak = weak && *r.Score < 75
			missed = missed && r.Count*5 < t.Sets*t.Goal*4
			poor := false
			for _, part := range []string{"Postur", "Kontrol", "Rentang"} {
				if v, ok := r.Parts[part]; ok && v >= 0 && v < 65 {
					poor = true
				}
			}
			fault = fault && poor
		}
		if weak || missed || fault {
			t.Hint = "Dua sesi belum stabil. Utamakan teknik sebelum menambah target."
			if missed && !weak && !fault {
				t.Hint = "Dua sesi di bawah 80% target. Coba volume lebih ringan."
			}
			if t.Goal > floor {
				t.Goal = max(floor, t.Goal-step)
				t.Adjustment = "ringan"
			}
			return t
		}
	}
	if last.Score == nil || *last.Score < 75 {
		t.Hint = rules[id].Cue
		return t
	}
	if len(recent) != 2 {
		return t
	}
	for _, r := range recent {
		for _, part := range []string{"Postur", "Kontrol", "Rentang"} {
			if v, ok := r.Parts[part]; ok && v < 70 {
				t.Hint = rules[id].Cue
				return t
			}
		}
		if r.Score == nil || *r.Score < 85 || r.Kg != t.Kg || r.Sets != t.Sets || r.Goal != t.Goal || r.Count < t.Sets*t.Goal || t.Unit == "dtk" && !r.Qualified {
			return t
		}
	}
	if t.Unit == "dtk" && t.Goal <= 40 {
		t.Goal += 5
		t.Hint = "Dua sesi stabil. Coba tambah 5 detik per set."
		t.Increase = true
		t.Adjustment = "naik"
	} else if t.Unit == "rep" && t.Goal < 16 {
		t.Goal++
		t.Hint = "Dua sesi stabil. Coba tambah 1 rep per set."
		t.Increase = true
		t.Adjustment = "naik"
	} else if t.Kg > 0 && t.Unit == "rep" {
		t.Hint = "Jika nyaman, tinjau beban bersama pelatih."
	}
	return t
}

func Project(in Input) (Result, error) {
	var out Result
	today, err := time.Parse(time.DateOnly, in.Today)
	if err != nil {
		return out, err
	}
	selected, err := time.Parse(time.DateOnly, in.Selected)
	if err != nil {
		selected = today
	}
	out.Today = key(today)
	out.Selected = key(selected)
	out.SelectedLabel = label(selected)
	p := in.Plan
	if p.Focus < 0 || p.Focus >= len(programs) || p.Level < 0 || p.Level > 2 {
		return out, errors.New("program tidak valid")
	}
	if p.Days != nil && !ValidPlan(p) {
		return out, errors.New("jadwal tidak valid")
	}
	scheduled := [7]bool{}
	if p.Days == nil {
		p.Days = []int{0, 2, 4}
	}
	for _, d := range p.Days {
		if d >= 0 && d < 7 && !scheduled[d] {
			scheduled[d] = true
			out.Scheduled++
		}
	}
	days := map[string]int{}
	moves := map[string]int{}
	var rows []Entry
	seen := map[string]bool{}
	for _, r := range in.Rows {
		_, e := time.Parse(time.DateOnly, r.Day)
		if e != nil || r.Day > in.Today || r.Example || r.Deleted || r.ID == "" || r.ID == "sample" || seen[r.ID] || r.Count <= 0 || rules[r.Exercise].ID == "" || r.Kg < 0 || r.Kg > 1500 {
			continue
		}
		seen[r.ID] = true
		if r.Score != nil && (*r.Score < 0 || *r.Score > 100) {
			r.Score = nil
		}
		rows = append(rows, r)
		days[r.Day]++
		moves[r.Exercise]++
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Date == rows[j].Date {
			return rows[i].ID > rows[j].ID
		}
		return rows[i].Date > rows[j].Date
	})
	out.Total = len(rows)
	out.ActiveDays = len(days)
	run := 0
	var prev string
	high := 0
	for _, r := range rows {
		if r.Day == out.Selected {
			out.Activity = append(out.Activity, r)
		}
		if r.Score != nil {
			high = max(high, *r.Score)
		}
		if r.Day == prev {
			continue
		}
		dt, _ := time.Parse(time.DateOnly, r.Day)
		if prev == key(dt.AddDate(0, 0, 1)) {
			run++
		} else {
			run = 1
		}
		out.Best = max(out.Best, run)
		prev = r.Day
	}
	end := today
	if days[in.Today] == 0 {
		end = end.AddDate(0, 0, -1)
	}
	for days[key(end)] > 0 {
		out.Streak++
		end = end.AddDate(0, 0, -1)
	}
	out.Badges = []Badge{
		{"Langkah awal", "1 sesi valid", out.Total >= 1},
		{"Konsisten", "3 hari beruntun", out.Best >= 3},
		{"Serba bisa", "5 jenis latihan", len(moves) >= 5},
		{"Teknik prima", "Skor sesi ≥ 90", high >= 90},
		{"Rutin", "10 hari aktif", out.ActiveDays >= 10},
		{"Maraton", "30 sesi valid", out.Total >= 30},
	}
	makeDay := func(dt time.Time) Day {
		return Day{key(dt), weekdays[weekday(dt)], dt.Day(), days[key(dt)], scheduled[weekday(dt)]}
	}
	monday := selected.AddDate(0, 0, -weekday(selected))
	out.WeekLabel = label(monday) + " – " + label(monday.AddDate(0, 0, 6))
	slot := 0
	for i := 0; i < 7; i++ {
		dt := monday.AddDate(0, 0, i)
		d := makeDay(dt)
		out.Week = append(out.Week, d)
		if !d.Planned {
			continue
		}
		if d.Sessions > 0 {
			out.Weekly++
		}
		if i == weekday(selected) {
			list := programs[p.Focus][slot%len(programs[p.Focus])]
			if len(p.Custom[i]) > 0 {
				list = p.Custom[i]
			}
			used := map[string]bool{}
			for _, id := range list {
				if rules[id].ID == "" || used[id] {
					continue
				}
				used[id] = true
				t := buildTarget(id, p, rows, today)
				for _, entry := range out.Activity {
					if entry.Exercise == id {
						t.Count += entry.Count
					}
				}
				out.Targets = append(out.Targets, t)
			}
		}
		slot++
	}
	for i := 1; i <= 7; i++ {
		d := selected.AddDate(0, 0, i)
		if scheduled[weekday(d)] {
			out.NextDay = key(d)
			break
		}
	}
	first := selected.AddDate(0, 0, 1-selected.Day())
	out.MonthLabel = months[first.Month()] + first.Format(" 2006")
	out.Offset = weekday(first)
	out.PreviousMonth = key(first.AddDate(0, -1, 0))
	out.NextMonth = key(first.AddDate(0, 1, 0))
	for day := first; day.Month() == first.Month(); day = day.AddDate(0, 0, 1) {
		out.Month = append(out.Month, makeDay(day))
	}
	id := in.Exercise
	if rules[id].ID == "" {
		id = "squat"
		if len(rows) > 0 {
			id = rows[0].Exercise
		}
	}
	out.Exercise = id
	out.Coach = personalize(id, rows)
	out.Unit = unit(id)
	n := in.Window
	if n != 7 && n != 28 && n != 90 {
		n = 28
	}
	out.Window = n
	from := today.AddDate(0, 0, 1-n)
	prior := from.AddDate(0, 0, -n)
	out.CurrentLabel = label(from) + " – " + label(today)
	out.PreviousLabel = label(prior) + " – " + label(from.AddDate(0, 0, -1))
	out.Groups = append([]Group{}, groups...)
	for i, g := range out.Groups {
		for _, r := range pose.Rules {
			for _, k := range muscles[r.ID] {
				if k == g.ID {
					out.Groups[i].Moves = append(out.Groups[i].Moves, r.ID)
				}
			}
		}
	}
	var current, previous []Entry
	var count, score, load Record
	for _, r := range rows {
		if r.Day >= key(from) {
			for i, g := range out.Groups {
				for _, k := range muscles[r.Exercise] {
					if k == g.ID {
						out.Groups[i].Sessions++
					}
				}
			}
		}
		if r.Exercise != id {
			continue
		}
		if r.Day >= key(from) {
			current = append(current, r)
		} else if r.Day >= key(prior) {
			previous = append(previous, r)
		}
		if float64(r.Count) > count.Value {
			count = Record{"Terbanyak", r.Day, r.ID, float64(r.Count)}
		}
		if r.Score != nil && (score.ID == "" || float64(*r.Score) > score.Value) {
			score = Record{"Skor terbaik", r.Day, r.ID, float64(*r.Score)}
		}
		if r.Kg > load.Value {
			load = Record{"Beban tertinggi", r.Day, r.ID, r.Kg}
		}
	}
	for _, rec := range []Record{count, score, load} {
		if rec.ID != "" {
			out.Records = append(out.Records, rec)
		}
	}
	out.CurrentCount, out.PreviousCount = len(current), len(previous)
	for _, name := range []string{"Skor teknik", "Rentang", "Postur", "Stabilitas", "Tempo", "Simetri", "Kontrol", "Konsistensi"} {
		avg := func(entries []Entry) *int {
			sum, n := 0, 0
			for _, r := range entries {
				v, ok := r.Parts[name]
				if name == "Skor teknik" && r.Score != nil {
					v, ok = *r.Score, true
				}
				if ok && v >= 0 && v <= 100 {
					sum += v
					n++
				}
			}
			if n == 0 {
				return nil
			}
			v := int(math.Round(float64(sum) / float64(n)))
			return &v
		}
		a, b := avg(current), avg(previous)
		if a != nil || b != nil {
			out.Comparison = append(out.Comparison, Comparison{name, a, b})
		}
	}
	return out, nil
}

func JSON(data []byte) any {
	var input Input
	if json.Unmarshal(data, &input) != nil {
		return nil
	}
	report, err := Project(input)
	if err != nil {
		return nil
	}
	return report
}

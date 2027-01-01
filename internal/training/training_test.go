package training

import (
	"gerak/internal/pose"
	"testing"
	"time"
)

const today = "2024-03-04" // Monday after leap day
func row(id string, offset, score int) Entry {
	d, _ := time.Parse(time.DateOnly, today)
	d = d.AddDate(0, 0, offset)
	return Entry{ID: id, Day: key(d), Date: d.UnixMilli(), Exercise: "squat", Score: &score, Count: 16, Goal: 8, Sets: 2, Kg: 5}
}
func report(t *testing.T, in Input) Result {
	t.Helper()
	in.Today = today
	r, err := Project(in)
	if err != nil {
		t.Fatal(err)
	}
	return r
}
func TestScheduleAndCivilDates(t *testing.T) {
	p := Plan{Days: []int{4, 0}, Focus: 1, Level: 2, Custom: map[int][]string{0: {"plank", "squat"}}}
	r := report(t, Input{Plan: p})
	if r.Scheduled != 2 || len(r.Targets) != 2 || r.Targets[0].Goal != 35 || r.Targets[1].Goal != 10 || r.Targets[1].Sets != 4 ||
		r.NextDay != "2024-03-08" || r.Week[0].Date != today {
		t.Fatal(r)
	}
	r = report(t, Input{Selected: "2024-02-29", Plan: p})
	if len(r.Month) != 29 || r.Offset != 3 || len(r.Targets) != 0 || r.NextDay != "2024-03-01" || r.PreviousMonth != "2024-01-01" || r.NextMonth != "2024-03-01" {
		t.Fatal(r)
	}
	if JSON([]byte(`{"today":"bad"}`)) != nil || JSON([]byte(`{"today":"2024-03-04","plan":{"level":3}}`)) != nil {
		t.Fatal("accepted malformed input")
	}
}
func TestProgression(t *testing.T) {
	first := row("a", 0, 90)
	second := row("b", -1, 85)
	goal := func(e Entry) Target { return report(t, Input{Rows: []Entry{e, first}}).Targets[0] }
	if g := goal(second); !g.Increase || g.Goal != 9 || g.Kg != 5 {
		t.Fatal(g)
	}
	for _, change := range []func(*Entry){
		func(e *Entry) { e.Day = today }, func(e *Entry) { e.Day = "2024-01-01" }, func(e *Entry) { e.Score = nil },
		func(e *Entry) { bad := 84; e.Score = &bad }, func(e *Entry) { e.Count-- }, func(e *Entry) { e.Kg++ }, func(e *Entry) { e.Sets++ }, func(e *Entry) { e.Goal-- },
	} {
		e := second
		change(&e)
		if goal(e).Increase {
			t.Fatal(e)
		}
	}
	for _, e := range []*Entry{&first, &second} {
		e.Exercise = "plank"
		e.Goal = 30
		e.Count = 60
		e.Qualified = true
	}
	hold := func() Target { return report(t, Input{Rows: []Entry{first, second}}).Targets[2] }
	if h := hold(); h.Goal != 35 || h.Unit != "dtk" {
		t.Fatal(h)
	}
	first.Qualified = false
	if h := hold(); h.Goal != 30 || h.Increase {
		t.Fatal(h)
	}
	for _, e := range []*Entry{&first, &second} {
		e.Goal = 45
		e.Count = 90
		e.Qualified = true
	}
	if h := hold(); h.Goal != 45 || h.Increase {
		t.Fatal(h)
	}
}
func TestRecordsStreakAndExclusions(t *testing.T) {
	rows := []Entry{row("a", -1, 90), row("b", -1, 87), row("c", -2, 81), row("d", -3, 75), row("e", -5, 85), row("b", -1, 87),
		row("sample", 0, 99), row("deleted", 0, 99), row("example", 0, 99), row("empty", 0, 99), row("future", 1, 99)}
	rows[7].Deleted = true
	rows[8].Example = true
	rows[9].Count = 0
	rows[1].Count = 19
	rows[2].Kg = 6.5
	r := report(t, Input{Rows: rows, Selected: rows[0].Day})
	if r.Total != 5 || r.ActiveDays != 4 || r.Streak != 3 || r.Best != 3 || r.Weekly != 2 || !r.Badges[1].Earned ||
		len(r.Activity) != 2 || r.Week[6].Sessions != 2 || len(r.Records) != 3 || r.Records[0].ID != "b" || r.Records[1].ID != "a" || r.Records[2].ID != "c" {
		t.Fatal(r)
	}
	if report(t, Input{Rows: rows[2:5]}).Streak != 0 {
		t.Fatal("stale streak")
	}
}
func TestPeriodsAndAnatomy(t *testing.T) {
	for _, n := range []int{7, 28, 90} {
		rows := []Entry{row("a", 0, 90), row("b", 1-n, 85), row("c", -n, 70), row("d", 1-2*n, 80), row("e", -2*n, 99)}
		rows[1].Parts = map[string]int{"Postur": 83}
		r := report(t, Input{Rows: rows, Window: n})
		if r.CurrentCount != 2 || r.PreviousCount != 2 || *r.Comparison[0].Current != 88 || *r.Comparison[0].Previous != 75 ||
			r.Comparison[1].Previous != nil || *r.Comparison[1].Current != 83 || r.Groups[6].Sessions != 2 || r.Groups[0].Sessions != 0 {
			t.Fatal(r)
		}
	}
	for _, rule := range pose.Rules {
		e := row("test", 0, 100)
		e.Exercise = rule.ID
		e.Score = nil
		e.Kg = 0
		r := report(t, Input{Rows: []Entry{e}})
		total := 0
		for _, g := range r.Groups {
			total += g.Sessions
		}
		if total == 0 || total != len(muscles[rule.ID]) || r.Exercise != rule.ID || len(r.Comparison) != 0 || len(r.Records) != 1 {
			t.Fatal(rule.ID)
		}
	}
}

func TestPersonalModel(t *testing.T) {
	rows := []Entry{row("first", 0, 83), row("second", -2, 80), row("third", -3, 90), row("sample", 0, 60)}
	for i := range rows {
		rows[i].Parts = map[string]int{"Postur": 65 + i*5, "Stabilitas": 90}
	}
	c := report(t, Input{Rows: rows}).Coach
	if !c.Learned || c.Focus != "Postur" || c.Samples != 3 || c.Change != -10 || c.Mean != 69 {
		t.Fatal(c)
	}
	if report(t, Input{Rows: rows, Exercise: "plank"}).Coach.Learned {
		t.Fatal("unrelated history")
	}
	rows[0].Score = nil
	if report(t, Input{Rows: rows}).Coach.Learned {
		t.Fatal("insufficient evidence")
	}
	if ValidPlan(Plan{Days: []int{0, 0}}) {
		t.Fatal("repeated day")
	}
}

func TestAdaptiveRecovery(t *testing.T) {
	a, b := row("a", 0, 70), row("b", -1, 73)
	target := func() Target { return report(t, Input{Rows: []Entry{a, b}}).Targets[0] }
	if got := target(); got.Goal != 7 || got.Adjustment != "ringan" || got.BaseGoal != 8 || got.Kg != 5 {
		t.Fatal(got)
	}
	b.Day = a.Day
	if got := target(); got.Goal != 8 || got.RecentDays != 1 {
		t.Fatal(got)
	}
	a, b = row("a", 0, 92), row("b", -1, 96)
	a.Parts = map[string]int{"Postur": 55}
	if got := target(); got.Goal != 8 || got.Increase {
		t.Fatal(got)
	}
	b.Parts = map[string]int{"Postur": 64}
	if got := target(); got.Goal != 7 {
		t.Fatal(got)
	}
	a.Goal, b.Goal = 6, 6
	if got := target(); got.Goal != 6 {
		t.Fatal(got)
	}
	a, b = row("a", 0, 89), row("b", -1, 95)
	a.Count, b.Count = 10, 8
	if got := target(); got.Goal != 7 {
		t.Fatal(got)
	}
	b.Score = nil
	if got := target(); got.Goal != 8 {
		t.Fatal(got)
	}
}

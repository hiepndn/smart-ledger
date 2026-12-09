package optimizer

import (
	"math/rand"
	"testing"

	"smartsplit/internal/domain"
)

func TestSplitEqualRemainder(t *testing.T) {
	got := SplitEqual(domain.Money(1000), []string{"a", "b", "c"})
	if got["a"]+got["b"]+got["c"] != 1000 {
		t.Fatalf("sum %v", got)
	}
	if got["a"] != 334 || got["b"] != 333 || got["c"] != 333 {
		t.Fatalf("got %v", got)
	}
}

func TestSplitByWeightsSevenShares(t *testing.T) {
	ids := []string{"a", "b", "c", "d", "e", "f"}
	weights := map[string]int{"a": 1, "b": 1, "c": 1, "d": 1, "e": 1, "f": 2}
	got := SplitByWeights(domain.Money(350_000), ids, weights)
	var sum domain.Money
	for _, id := range ids {
		sum += got[id]
	}
	if sum != 350_000 {
		t.Fatalf("sum %d got %v", sum, got)
	}
	if got["f"] != 100_000 {
		t.Fatalf("double share want 100000 got %d (%v)", got["f"], got)
	}
	for _, id := range []string{"a", "b", "c", "d", "e"} {
		if got[id] != 50_000 {
			t.Fatalf("%s want 50000 got %d", id, got[id])
		}
	}
}

func TestApplyFloorRounding(t *testing.T) {
	shares := SplitEqual(domain.Money(1000), []string{"a", "b", "c"})
	ApplyFloorRounding(shares, 100, "a")
	sum := shares["a"] + shares["b"] + shares["c"]
	if sum != 1000 {
		t.Fatalf("sum %d", sum)
	}
	if shares["b"]%100 != 0 || shares["c"]%100 != 0 {
		t.Fatalf("not floored %v", shares)
	}
}

func applyTransfers(balances []Balance, tx []Transfer) map[string]int64 {
	net := map[string]int64{}
	for _, b := range balances {
		net[b.MemberID] = b.Amount.Int64()
	}
	for _, txx := range tx {
		net[txx.FromMemberID] += txx.Amount.Int64()
		net[txx.ToMemberID] -= txx.Amount.Int64()
	}
	return net
}

func assertSettled(t *testing.T, balances []Balance, tx []Transfer) {
	t.Helper()
	net := applyTransfers(balances, tx)
	for id, v := range net {
		if v != 0 {
			t.Fatalf("%s leftover %d after %+v", id, v, tx)
		}
	}
	for _, txx := range tx {
		if txx.Amount <= 0 {
			t.Fatalf("non-positive %v", txx)
		}
		if txx.FromMemberID == txx.ToMemberID {
			t.Fatalf("self transfer %v", txx)
		}
	}
}

func TestOptimizeOneHubSettles(t *testing.T) {
	balances := []Balance{
		{MemberID: "a", Amount: 500_000},
		{MemberID: "b", Amount: 200_000},
		{MemberID: "c", Amount: -400_000},
		{MemberID: "d", Amount: -300_000},
	}
	tx, err := Optimize(balances, domain.OptimizationModeOneHub, 1000)
	if err != nil {
		t.Fatal(err)
	}
	assertSettled(t, balances, tx)
}

func TestOptimizeMinTxPairwise(t *testing.T) {
	balances := []Balance{
		{MemberID: "a", Amount: 245_000},
		{MemberID: "b", Amount: -245_000},
		{MemberID: "c", Amount: 185_000},
		{MemberID: "d", Amount: -185_000},
		{MemberID: "e", Amount: 140_000},
		{MemberID: "f", Amount: -140_000},
	}
	tx, err := Optimize(balances, domain.OptimizationModeMinTx, 1000)
	if err != nil {
		t.Fatal(err)
	}
	assertSettled(t, balances, tx)
	if len(tx) != 3 {
		t.Fatalf("want 3 got %d %+v", len(tx), tx)
	}
}

func TestOptimizeMinTxBeatsGreedyOnDetachedGroups(t *testing.T) {
	// Two independent pairs + one triple that greedy may scramble.
	balances := []Balance{
		{MemberID: "a", Amount: -100},
		{MemberID: "b", Amount: 100},
		{MemberID: "c", Amount: -200},
		{MemberID: "d", Amount: 200},
		{MemberID: "e", Amount: -300},
		{MemberID: "f", Amount: 100},
		{MemberID: "g", Amount: 200},
	}
	rounded := RoundNets(balances, 1)
	greedy := greedyMatch(filterNonZero(rounded))
	exact, err := Optimize(balances, domain.OptimizationModeMinTx, 1)
	if err != nil {
		t.Fatal(err)
	}
	assertSettled(t, balances, exact)
	if len(exact) > len(greedy) {
		t.Fatalf("exact %d > greedy %d; exact=%+v greedy=%+v", len(exact), len(greedy), exact, greedy)
	}
	// Optimal: 2 + 2 + 2 = 3? pairs need 1 each (2) + triple needs 2 = 4 transfers for 7 people with 3 zero-sum groups → 7-3=4
	if len(exact) != 4 {
		t.Fatalf("want 4 got %d %+v", len(exact), exact)
	}
}

func TestOptimizeMaxOneCollectForwardCase(t *testing.T) {
	// Nets from bun + badminton group (pre-round), root = Na.
	balances := []Balance{
		{MemberID: "Hiep", Amount: 46_140},
		{MemberID: "Na", Amount: 307_141},
		{MemberID: "Duy", Amount: -127_857},
		{MemberID: "DuyAnh", Amount: 193_144},
		{MemberID: "Hai", Amount: -132_856},
		{MemberID: "Cong", Amount: -142_856},
		{MemberID: "Vu", Amount: -142_856},
	}
	tx, err := Optimize(balances, domain.OptimizationModeMaxOnePerPerson, 1000)
	if err != nil {
		t.Fatal(err)
	}
	rounded := RoundNets(balances, 1000)
	assertSettled(t, rounded, tx)

	outDeg := map[string]int{}
	var maxAmt int64
	for _, txx := range tx {
		outDeg[txx.FromMemberID]++
		if txx.Amount.Int64() > maxAmt {
			maxAmt = txx.Amount.Int64()
		}
	}
	for id, d := range outDeg {
		if d > 1 {
			t.Fatalf("%s out-degree %d %+v", id, d, tx)
		}
	}
	// Collect-forward should keep amounts near real nets, not a long prefix chain (~500k+).
	if maxAmt > 200_000 {
		t.Fatalf("transfer too large %d (want collect-forward) %+v", maxAmt, tx)
	}
	if outDeg["Na"] != 0 {
		t.Fatalf("root Na should not send %+v", tx)
	}
}

func TestOptimizeMaxOneOutDegree(t *testing.T) {
	balances := []Balance{
		{MemberID: "a", Amount: -500_000},
		{MemberID: "b", Amount: 200_000},
		{MemberID: "c", Amount: 300_000},
		{MemberID: "d", Amount: -100_000},
		{MemberID: "e", Amount: 100_000},
	}
	tx, err := Optimize(balances, domain.OptimizationModeMaxOnePerPerson, 1000)
	if err != nil {
		t.Fatal(err)
	}
	assertSettled(t, balances, tx)

	outDeg := map[string]int{}
	for _, txx := range tx {
		outDeg[txx.FromMemberID]++
	}
	for id, d := range outDeg {
		if d > 1 {
			t.Fatalf("%s out-degree %d want ≤1 transfers=%+v", id, d, tx)
		}
	}
}

func TestOptimizeMaxOneDiffersFromOneHub(t *testing.T) {
	balances := []Balance{
		{MemberID: "a", Amount: -500_000},
		{MemberID: "b", Amount: 200_000},
		{MemberID: "c", Amount: 300_000},
	}
	hub, err := Optimize(balances, domain.OptimizationModeOneHub, 1000)
	if err != nil {
		t.Fatal(err)
	}
	maxOne, err := Optimize(balances, domain.OptimizationModeMaxOnePerPerson, 1000)
	if err != nil {
		t.Fatal(err)
	}
	assertSettled(t, balances, hub)
	assertSettled(t, balances, maxOne)

	hubOut := map[string]int{}
	for _, txx := range hub {
		hubOut[txx.FromMemberID]++
	}
	// ONE_HUB: hub c pays b → c has out-degree 1, a has 1. Actually a→c and c→b, both outdeg 1.
	// With only one debtor, topologies may look similar. Use case where hub must pay many:
	balances2 := []Balance{
		{MemberID: "a", Amount: -600_000},
		{MemberID: "b", Amount: -400_000},
		{MemberID: "c", Amount: 500_000},
		{MemberID: "d", Amount: 300_000},
		{MemberID: "e", Amount: 200_000},
	}
	hub2, _ := Optimize(balances2, domain.OptimizationModeOneHub, 1000)
	max2, _ := Optimize(balances2, domain.OptimizationModeMaxOnePerPerson, 1000)
	assertSettled(t, balances2, hub2)
	assertSettled(t, balances2, max2)

	hubOutC := 0
	for _, txx := range hub2 {
		if txx.FromMemberID == "c" {
			hubOutC++
		}
	}
	maxOut := map[string]int{}
	for _, txx := range max2 {
		maxOut[txx.FromMemberID]++
	}
	for id, d := range maxOut {
		if d > 1 {
			t.Fatalf("maxOne %s out %d", id, d)
		}
	}
	// ONE_HUB hub c sends to other creditors → out-degree >= 2
	if hubOutC < 2 {
		t.Fatalf("expected hub out-degree >=2 got %d %+v", hubOutC, hub2)
	}
}

func TestOptimizeFuzzAllModes(t *testing.T) {
	rng := rand.New(rand.NewSource(42))
	modes := []domain.OptimizationMode{
		domain.OptimizationModeOneHub,
		domain.OptimizationModeMinTx,
		domain.OptimizationModeMaxOnePerPerson,
	}
	for trial := 0; trial < 40; trial++ {
		n := 2 + rng.Intn(9) // 2..10
		raw := make([]int64, n)
		var sum int64
		for i := 0; i < n-1; i++ {
			raw[i] = int64(rng.Intn(2001)-1000) * 1000
			sum += raw[i]
		}
		raw[n-1] = -sum
		balances := make([]Balance, n)
		for i := 0; i < n; i++ {
			balances[i] = Balance{MemberID: string(rune('a' + i)), Amount: domain.Money(raw[i])}
		}
		for _, mode := range modes {
			tx, err := Optimize(balances, mode, 1000)
			if err != nil {
				t.Fatalf("trial %d mode %s: %v", trial, mode, err)
			}
			rounded := RoundNets(balances, 1000)
			assertSettled(t, rounded, tx)
			if mode == domain.OptimizationModeMaxOnePerPerson {
				outDeg := map[string]int{}
				for _, txx := range tx {
					outDeg[txx.FromMemberID]++
				}
				for id, d := range outDeg {
					if d > 1 {
						t.Fatalf("trial %d maxOne %s out %d %+v", trial, id, d, tx)
					}
				}
			}
		}
		minTx, _ := Optimize(balances, domain.OptimizationModeMinTx, 1000)
		greedy := greedyMatch(filterNonZero(RoundNets(balances, 1000)))
		if len(minTx) > len(greedy) {
			t.Fatalf("trial %d minTx %d > greedy %d", trial, len(minTx), len(greedy))
		}
	}
}

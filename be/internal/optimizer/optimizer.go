package optimizer

import (
	"sort"

	"smartsplit/internal/domain"
)

const minTxExactLimit = 16

// Balance is net amount per member. Positive = should receive, negative = should pay.
type Balance struct {
	MemberID string
	Amount   domain.Money
}

type Transfer struct {
	FromMemberID string
	ToMemberID   string
	Amount       domain.Money
}

// RoundNets snaps each net to roundingUnit (nearest), then dumps leftover dong
// onto the largest |net| so the total still sums to zero.
func RoundNets(balances []Balance, roundingUnit int) []Balance {
	if roundingUnit <= 1 || len(balances) == 0 {
		return balances
	}
	unit := int64(roundingUnit)
	out := make([]Balance, len(balances))
	copy(out, balances)

	var leftover int64
	var dumpIdx int
	var dumpAbs int64
	for i, b := range out {
		raw := b.Amount.Int64()
		abs := raw
		if abs < 0 {
			abs = -abs
		}
		if abs >= dumpAbs {
			dumpAbs = abs
			dumpIdx = i
		}
		rounded := roundNearest(raw, unit)
		leftover += raw - rounded
		out[i].Amount = domain.Money(rounded)
	}
	if leftover != 0 {
		out[dumpIdx].Amount = domain.Money(out[dumpIdx].Amount.Int64() + leftover)
	}
	return out
}

func roundNearest(amount, unit int64) int64 {
	if unit <= 1 {
		return amount
	}
	neg := amount < 0
	abs := amount
	if neg {
		abs = -abs
	}
	q := abs / unit
	r := abs % unit
	if r*2 >= unit {
		q++
	}
	out := q * unit
	if neg {
		return -out
	}
	return out
}

// Optimize returns settlement transfers for the given mode.
//
//	ONE_HUB:            gom về 1 đầu mối (người nhận nhiều nhất), nợ → hub → có
//	MIN_TX:             ít lệnh nhất (DP bitmask khi n<=16, fallback greedy)
//	MAX_ONE_PER_PERSON: mỗi người CHUYỂN tối đa 1 lệnh; thu vào người được nhận rồi chỉ đẩy phần dư
func Optimize(balances []Balance, mode domain.OptimizationMode, roundingUnit int) ([]Transfer, error) {
	rounded := RoundNets(balances, roundingUnit)
	nonzero := filterNonZero(rounded)
	switch mode {
	case domain.OptimizationModeMinTx:
		return minTx(nonzero), nil
	case domain.OptimizationModeMaxOnePerPerson:
		return maxOnePerPerson(nonzero), nil
	default:
		return oneHub(nonzero), nil
	}
}

func filterNonZero(balances []Balance) []Balance {
	out := make([]Balance, 0, len(balances))
	for _, b := range balances {
		if b.Amount != 0 {
			out = append(out, b)
		}
	}
	return out
}

// oneHub: debtors pay hub, hub pays other creditors.
func oneHub(balances []Balance) []Transfer {
	hubID := pickLargestCreditor(balances)
	if hubID == "" {
		return nil
	}
	return settleThroughHub(balances, hubID)
}

func pickLargestCreditor(balances []Balance) string {
	var hubID string
	var hubAmt int64
	for _, b := range balances {
		n := b.Amount.Int64()
		if n > hubAmt {
			hubAmt = n
			hubID = b.MemberID
		}
	}
	return hubID
}

func settleThroughHub(balances []Balance, hubID string) []Transfer {
	type pair struct {
		id     string
		amount int64
	}
	var debtors, creditors []pair
	for _, b := range balances {
		n := b.Amount.Int64()
		switch {
		case n < 0:
			debtors = append(debtors, pair{b.MemberID, -n})
		case n > 0:
			creditors = append(creditors, pair{b.MemberID, n})
		}
	}
	var out []Transfer
	for _, d := range debtors {
		if d.id == hubID || d.amount == 0 {
			continue
		}
		out = append(out, Transfer{FromMemberID: d.id, ToMemberID: hubID, Amount: domain.Money(d.amount)})
	}
	for _, c := range creditors {
		if c.id == hubID || c.amount == 0 {
			continue
		}
		out = append(out, Transfer{FromMemberID: hubID, ToMemberID: c.id, Amount: domain.Money(c.amount)})
	}
	return out
}

// maxOnePerPerson: each person sends at most one transfer (may receive many).
// Prefer a shallow tree into the largest creditor (root):
//  1) Debtors pay other creditors until each is funded (small creditors first).
//  2) Leftover debtors pay root directly.
//  3) Funded creditors forward only their surplus to root.
// Falls back to a linear chain when debtors cannot cover every non-root creditor
// (e.g. fewer debtors than intermediate creditors).
func maxOnePerPerson(balances []Balance) []Transfer {
	if len(balances) < 2 {
		return nil
	}
	root := pickLargestCreditor(balances)
	if root == "" {
		return nil
	}

	type item struct {
		id  string
		net int64
	}
	var debtors, others []item
	for _, b := range balances {
		n := b.Amount.Int64()
		if b.MemberID == root {
			continue
		}
		if n < 0 {
			debtors = append(debtors, item{b.MemberID, n})
		} else if n > 0 {
			others = append(others, item{b.MemberID, n})
		}
	}
	sort.Slice(debtors, func(i, j int) bool {
		return debtors[i].net < debtors[j].net // larger debt first
	})
	sort.Slice(others, func(i, j int) bool {
		return others[i].net < others[j].net // smaller credit first
	})

	received := make(map[string]int64, len(balances))
	var out []Transfer

	di := 0
	for _, c := range others {
		for di < len(debtors) && received[c.id] < c.net {
			d := debtors[di]
			di++
			amt := -d.net
			out = append(out, Transfer{
				FromMemberID: d.id,
				ToMemberID:   c.id,
				Amount:       domain.Money(amt),
			})
			received[c.id] += amt
		}
	}
	for ; di < len(debtors); di++ {
		d := debtors[di]
		amt := -d.net
		out = append(out, Transfer{
			FromMemberID: d.id,
			ToMemberID:   root,
			Amount:       domain.Money(amt),
		})
		received[root] += amt
	}

	var hasDeficit bool
	for _, c := range others {
		rem := received[c.id] - c.net
		switch {
		case rem > 0:
			out = append(out, Transfer{
				FromMemberID: c.id,
				ToMemberID:   root,
				Amount:       domain.Money(rem),
			})
		case rem < 0:
			hasDeficit = true
		}
	}
	if !hasDeficit {
		return out
	}

	// Some intermediate creditors got no (or too little) debtor inflow — linear chain
	// always settles when each node may send at most once.
	return maxOneChain(balances)
}

// maxOneChain settles by a single path into the largest creditor.
// Transfer amounts are prefix sums (can look large; used as fallback).
func maxOneChain(balances []Balance) []Transfer {
	if len(balances) < 2 {
		return nil
	}
	root := pickLargestCreditor(balances)
	if root == "" {
		return nil
	}

	type item struct {
		id  string
		net int64
	}
	var debtors, others []item
	var rootNet int64
	for _, b := range balances {
		n := b.Amount.Int64()
		if b.MemberID == root {
			rootNet = n
			continue
		}
		if n < 0 {
			debtors = append(debtors, item{b.MemberID, n})
		} else if n > 0 {
			others = append(others, item{b.MemberID, n})
		}
	}
	sort.Slice(debtors, func(i, j int) bool {
		return debtors[i].net < debtors[j].net
	})
	sort.Slice(others, func(i, j int) bool {
		return others[i].net < others[j].net
	})

	chain := make([]item, 0, len(balances))
	chain = append(chain, debtors...)
	chain = append(chain, others...)
	chain = append(chain, item{root, rootNet})

	var out []Transfer
	var prefix int64
	for i := 0; i < len(chain)-1; i++ {
		prefix += chain[i].net
		amt := -prefix
		if amt > 0 {
			out = append(out, Transfer{
				FromMemberID: chain[i].id,
				ToMemberID:   chain[i+1].id,
				Amount:       domain.Money(amt),
			})
		}
	}
	return out
}

func minTx(balances []Balance) []Transfer {
	n := len(balances)
	if n < 2 {
		return nil
	}
	if n > minTxExactLimit {
		return greedyMatch(balances)
	}
	return minTxExact(balances)
}

// minTxExact finds a maximum partition into zero-sum subsets via DP bitmask,
// then settles each subset with greedy (k people → k-1 transfers).
func minTxExact(balances []Balance) []Transfer {
	n := len(balances)
	N := 1 << n
	nets := make([]int64, n)
	for i, b := range balances {
		nets[i] = b.Amount.Int64()
	}

	sum := make([]int64, N)
	for mask := 1; mask < N; mask++ {
		lb := mask & -mask
		i := bitIndex(lb)
		sum[mask] = sum[mask^lb] + nets[i]
	}

	// dp[mask] = max zero-sum parts in a full partition of mask (0 if sum≠0).
	dp := make([]int, N)
	split := make([]int, N) // one zero-sum part peeled off (0 = whole mask)
	for mask := 1; mask < N; mask++ {
		if sum[mask] != 0 {
			continue
		}
		dp[mask] = 1
		split[mask] = mask
		for sub := mask; sub > 0; sub = (sub - 1) & mask {
			if sub == mask || sum[sub] != 0 || dp[sub] == 0 {
				continue
			}
			rest := mask ^ sub
			if dp[rest] == 0 {
				continue
			}
			val := dp[sub] + dp[rest]
			if val > dp[mask] {
				dp[mask] = val
				split[mask] = sub
			}
		}
	}

	var groups [][]Balance
	var collect func(mask int)
	collect = func(mask int) {
		if mask == 0 {
			return
		}
		if split[mask] == mask || split[mask] == 0 {
			var g []Balance
			for i := 0; i < n; i++ {
				if mask&(1<<i) != 0 {
					g = append(g, balances[i])
				}
			}
			groups = append(groups, g)
			return
		}
		sub := split[mask]
		collect(sub)
		collect(mask ^ sub)
	}
	collect(N - 1)

	var out []Transfer
	for _, g := range groups {
		out = append(out, greedyMatch(g)...)
	}
	return out
}

func bitIndex(bit int) int {
	i := 0
	for bit > 1 {
		bit >>= 1
		i++
	}
	return i
}

func greedyMatch(balances []Balance) []Transfer {
	type pair struct {
		id     string
		amount int64
	}
	var debtors, creditors []pair
	for _, b := range balances {
		n := b.Amount.Int64()
		if n < 0 {
			debtors = append(debtors, pair{b.MemberID, -n})
		} else if n > 0 {
			creditors = append(creditors, pair{b.MemberID, n})
		}
	}
	sort.Slice(debtors, func(i, j int) bool { return debtors[i].amount > debtors[j].amount })
	sort.Slice(creditors, func(i, j int) bool { return creditors[i].amount > creditors[j].amount })

	var out []Transfer
	i, j := 0, 0
	for i < len(debtors) && j < len(creditors) {
		pay := debtors[i].amount
		if creditors[j].amount < pay {
			pay = creditors[j].amount
		}
		if pay > 0 {
			out = append(out, Transfer{
				FromMemberID: debtors[i].id,
				ToMemberID:   creditors[j].id,
				Amount:       domain.Money(pay),
			})
		}
		debtors[i].amount -= pay
		creditors[j].amount -= pay
		if debtors[i].amount == 0 {
			i++
		}
		if creditors[j].amount == 0 {
			j++
		}
	}
	return out
}

// SplitEqual distributes amount across n members using largest remainder so the sum matches exactly.
func SplitEqual(amount domain.Money, memberIDs []string) map[string]domain.Money {
	n := len(memberIDs)
	out := make(map[string]domain.Money, n)
	if n == 0 {
		return out
	}

	base := amount.Int64() / int64(n)
	rem := amount.Int64() % int64(n)
	for i, id := range memberIDs {
		share := base
		if int64(i) < rem {
			share++
		}
		out[id] = domain.Money(share)
	}
	return out
}

// SplitByWeights distributes amount by integer weights (shares) using largest remainder.
// memberIDs order is preserved for remainder ties. weights[id] must be > 0 for each id.
func SplitByWeights(amount domain.Money, memberIDs []string, weights map[string]int) map[string]domain.Money {
	n := len(memberIDs)
	out := make(map[string]domain.Money, n)
	if n == 0 {
		return out
	}
	var totalW int64
	for _, id := range memberIDs {
		w := weights[id]
		if w < 0 {
			w = 0
		}
		totalW += int64(w)
	}
	if totalW == 0 {
		return SplitEqual(amount, memberIDs)
	}

	type remItem struct {
		id   string
		frac int64
		idx  int
	}
	rems := make([]remItem, 0, n)
	var allocated int64
	raw := amount.Int64()
	for i, id := range memberIDs {
		w := int64(weights[id])
		if w < 0 {
			w = 0
		}
		prod := raw * w
		base := prod / totalW
		out[id] = domain.Money(base)
		allocated += base
		rems = append(rems, remItem{id: id, frac: prod % totalW, idx: i})
	}
	leftover := raw - allocated
	sort.SliceStable(rems, func(i, j int) bool {
		if rems[i].frac == rems[j].frac {
			return rems[i].idx < rems[j].idx
		}
		return rems[i].frac > rems[j].frac
	})
	for i := int64(0); i < leftover && int(i) < len(rems); i++ {
		id := rems[i].id
		out[id] = domain.Money(out[id].Int64() + 1)
	}
	return out
}

// ApplyFloorRounding floors each share to roundingUnit and dumps leftover onto dumpOn (usually the payer).
func ApplyFloorRounding(shares map[string]domain.Money, roundingUnit int, dumpOn string) {
	if roundingUnit <= 1 || len(shares) == 0 {
		return
	}
	unit := int64(roundingUnit)
	var leftover int64
	for id, m := range shares {
		raw := m.Int64()
		floored := raw - (raw % unit)
		leftover += raw - floored
		shares[id] = domain.Money(floored)
	}
	if leftover == 0 {
		return
	}
	if _, ok := shares[dumpOn]; !ok {
		for id := range shares {
			dumpOn = id
			break
		}
	}
	shares[dumpOn] = domain.Money(shares[dumpOn].Int64() + leftover)
}

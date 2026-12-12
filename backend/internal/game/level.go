package game

import (
	"crypto/rand"
	"math/big"
	"strings"
	"time"
)

// Level sets how fast the signals are sent, what they contain and how long a
// run may take.
type Level struct {
	ID    string
	WPM   int
	Limit time.Duration
	// group returns one random group of the given length.
	group func(length int) string
	// shapes holds the group lengths of each signal, in order.
	shapes [SignalCount][]int
}

// Levels is ordered from easiest to hardest.
var Levels = []Level{
	{ID: "calm", WPM: 10, Limit: 30 * time.Minute, group: word, shapes: [SignalCount][]int{{3}, {4}, {5}, {3, 4}, {4, 5}}},
	{ID: "swell", WPM: 13, Limit: 20 * time.Minute, group: code, shapes: [SignalCount][]int{{3}, {4}, {5}, {3, 3}, {3, 4}}},
	{ID: "storm", WPM: 20, Limit: 15 * time.Minute, group: code, shapes: [SignalCount][]int{{5}, {6}, {4, 4}, {5, 5}, {5, 5, 5}}},
}

func LevelByID(id string) (Level, bool) {
	for _, l := range Levels {
		if l.ID == id {
			return l, true
		}
	}
	return Level{}, false
}

func (l Level) answers() []string {
	out := make([]string, SignalCount)
	for i, shape := range l.shapes {
		groups := make([]string, len(shape))
		for j, length := range shape {
			groups[j] = l.group(length)
		}
		out[i] = strings.Join(groups, " ")
	}
	return out
}

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

func code(length int) string {
	var b strings.Builder
	for range length {
		b.WriteByte(alphabet[pick(len(alphabet))])
	}
	return b.String()
}

func word(length int) string {
	list := words[length]
	return list[pick(len(list))]
}

// pick uses crypto/rand so that past answers do not help predict later ones.
func pick(n int) int {
	i, err := rand.Int(rand.Reader, big.NewInt(int64(n)))
	if err != nil {
		panic(err) // crypto/rand never fails on supported systems
	}
	return int(i.Int64())
}

var words = map[int][]string{
	3: strings.Fields(`ANT ARM BAY BEE BOX CAP COD CUP DEW EEL EGG ELM FIG FIN FOG FOX GEM GUM HAT
		HEN HUT ICE INK IVY JAM JAR JET KEG KEY KIT LAP LOG MAP MOP MUD NET NUT OAK OAR OWL PAN
		PEA PIE RAM RAY ROD RUM RYE SAP SEA SKY SUN TAR TEA TIN TUB URN VAN WAX WEB YAK ZIP`),
	4: strings.Fields(`ARCH BARN BEAM BELL BOAT BUOY CAVE CLAM COAL CORD CRAB DECK DOCK DUNE FERN
		FISH FLAG FOAM FROG GALE GATE GOLD GULL HARP HAWK HELM HOOK HULL IRIS JADE KELP KITE KNOT
		LAMP LEAF LIME LYNX MAST MIST MOON MOSS OATS PEAR PIER PLUM PORT RAFT RAIN REEF ROPE SAIL
		SALT SAND SEAL SHIP SNOW STAR SURF SWAN TIDE WAVE WIND WOLF YARN ZINC`),
	5: strings.Fields(`AMBER ANGLE APPLE ARROW BEACH BERRY BRASS BRICK BRINE CABIN CABLE CANOE CEDAR
		CHAIN CHART CLIFF CLOUD CORAL CRANE DELTA DRIFT EAGLE EMBER FERRY FLAME FLOAT FROST GHOST
		GLOBE GRAPE HATCH HERON HORSE HOUSE KAYAK LEMON LIGHT MAPLE MOTOR NIGHT NORTH OCEAN OLIVE
		OTTER PEARL PILOT PLANK QUILT RADIO RIVER ROBIN SHELL SHORE SMOKE SOUTH SQUID STONE STORM
		TIGER TORCH TOWER WATER WHALE WHEAT YACHT ZEBRA`),
}

package morse

import (
	"encoding/binary"
	"strings"
	"testing"
)

// decode listens to rendered audio the way a player would: by tone length.
func decode(t *testing.T, wav []byte, wpm int) string {
	t.Helper()
	if string(wav[:4]) != "RIFF" || int(binary.LittleEndian.Uint32(wav[40:])) != len(wav)-44 {
		t.Fatal("malformed WAV header")
	}
	letters := map[string]rune{}
	for r, code := range codes {
		letters[code] = r
	}
	dit := sampleRate * 6 / 5 / wpm
	var out, mark strings.Builder
	flush := func() {
		if mark.Len() > 0 {
			out.WriteRune(letters[mark.String()])
			mark.Reset()
		}
	}
	// A tone crosses zero constantly, so only a longer quiet stretch is a gap.
	on, quiet := 0, 0
	for i := 44; i < len(wav); i += 2 {
		if int16(binary.LittleEndian.Uint16(wav[i:])) != 0 {
			if quiet > dit/2 {
				if on > 0 {
					mark.WriteByte(map[bool]byte{true: '-', false: '.'}[on > 2*dit])
				}
				on = 0
				if quiet > 2*dit {
					flush()
				}
				if quiet > 5*dit && out.Len() > 0 {
					out.WriteByte(' ')
				}
			} else {
				on += quiet
			}
			quiet = 0
			on++
		} else {
			quiet++
		}
	}
	mark.WriteByte(map[bool]byte{true: '-', false: '.'}[on > 2*dit])
	flush()
	return out.String()
}

func TestWAVDecodesBackToTheText(t *testing.T) {
	for _, text := range []string{"E", "SOS", "PARIS 73", "ABCDEFGHIJKLM", "NOPQRSTUVWXYZ", "0123456789"} {
		for _, wpm := range []int{10, 15, 20} {
			if got := decode(t, WAV(text, wpm), wpm); got != text {
				t.Errorf("%d wpm: rendered %q, heard %q", wpm, text, got)
			}
		}
	}
}

func TestParisIsFiftyDits(t *testing.T) {
	total := 7 // the standard counts the word gap that follows
	for _, s := range segments("PARIS") {
		total += s.dits
	}
	if total != 50 {
		t.Errorf("PARIS lasts %d dits, want 50", total)
	}
}

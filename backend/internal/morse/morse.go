// Package morse turns text into Morse code and Morse code into sound.
package morse

import (
	"bytes"
	"encoding/binary"
	"math"
	"time"
)

var codes = map[rune]string{
	'A': ".-", 'B': "-...", 'C': "-.-.", 'D': "-..", 'E': ".", 'F': "..-.",
	'G': "--.", 'H': "....", 'I': "..", 'J': ".---", 'K': "-.-", 'L': ".-..",
	'M': "--", 'N': "-.", 'O': "---", 'P': ".--.", 'Q': "--.-", 'R': ".-.",
	'S': "...", 'T': "-", 'U': "..-", 'V': "...-", 'W': ".--", 'X': "-..-",
	'Y': "-.--", 'Z': "--..",
	'0': "-----", '1': ".----", '2': "..---", '3': "...--", '4': "....-",
	'5': ".....", '6': "-....", '7': "--...", '8': "---..", '9': "----.",
}

const (
	sampleRate = 8000
	toneHz     = 620
	amplitude  = 0.6 * math.MaxInt16
	leadIn     = 200 * time.Millisecond
	ramp       = 5 * time.Millisecond // softens each edge so the tone does not click
)

// segment is a stretch of tone or silence measured in dits.
type segment struct {
	on   bool
	dits int
}

// segments uses the standard spacing: 1 dit inside a letter, 3 between
// letters, 7 between words. Characters without a code are skipped.
func segments(text string) []segment {
	var out []segment
	gap := 0
	for _, char := range text {
		if char == ' ' {
			gap = 7
			continue
		}
		for _, mark := range codes[char] {
			if gap > 0 && len(out) > 0 {
				out = append(out, segment{false, gap})
			}
			dits := 1
			if mark == '-' {
				dits = 3
			}
			out = append(out, segment{true, dits})
			gap = 1
		}
		gap = 3
	}
	return out
}

// WAV renders text as 16-bit mono audio at the given words per minute.
func WAV(text string, wpm int) []byte {
	dit := sampleRate * 6 / 5 / wpm // PARIS standard: one dit lasts 1.2s / wpm
	silence := make([]int16, samples(leadIn))

	pcm := append([]int16{}, silence...)
	for _, s := range segments(text) {
		pcm = append(pcm, tone(s.dits*dit, s.on)...)
	}
	pcm = append(pcm, silence...)

	size := uint32(len(pcm) * 2)
	var buf bytes.Buffer
	buf.Grow(44 + int(size))
	buf.WriteString("RIFF")
	write(&buf, 36+size)
	buf.WriteString("WAVEfmt ")
	write(&buf, uint32(16), uint16(1), uint16(1), uint32(sampleRate), uint32(sampleRate*2), uint16(2), uint16(16))
	buf.WriteString("data")
	write(&buf, size, pcm)
	return buf.Bytes()
}

func tone(n int, on bool) []int16 {
	out := make([]int16, n)
	if !on {
		return out
	}
	edge := float64(samples(ramp))
	for i := range out {
		envelope := min(1, float64(i)/edge, float64(n-1-i)/edge)
		out[i] = int16(amplitude * envelope * math.Sin(2*math.Pi*toneHz*float64(i)/sampleRate))
	}
	return out
}

func samples(d time.Duration) int { return int(d * sampleRate / time.Second) }

func write(buf *bytes.Buffer, values ...any) {
	for _, v := range values {
		binary.Write(buf, binary.LittleEndian, v) // a bytes.Buffer write cannot fail
	}
}

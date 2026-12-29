package preview

import (
	"regexp"
	"strings"
	"testing"

	"github.com/usfm-tools/usfm-parser-go/parser"
)

const multiVerse = "\\id GEN\n\\c 1\n\\p\n\\v 1 A. \\v 2 B."

// --- ported from the original TypeScript view model tests ---

func buildFrom(t *testing.T, source string, opts Options) *Document {
	t.Helper()
	return BuildPreview(parser.Parse(source).Document, opts)
}

func lineBlocks(blocks []Block) []Block {
	out := []Block{}
	for _, b := range blocks {
		if b.Kind == BlockLine {
			out = append(out, b)
		}
	}
	return out
}

func TestBuildPreviewChapterAndVerse(t *testing.T) {
	preview := buildFrom(t, "\\id GEN Test\n\\c 1\n\\p\n\\v 1 Hello world.", Options{})
	if len(preview.Books) != 1 {
		t.Fatalf("books = %d, want 1", len(preview.Books))
	}
	book := preview.Books[0]
	if book.Code != "GEN" {
		t.Errorf("code = %q, want GEN", book.Code)
	}
	if len(book.Chapters) != 1 {
		t.Fatalf("chapters = %d, want 1", len(book.Chapters))
	}
	ch := book.Chapters[0]
	if ch.Number != "1" {
		t.Errorf("chapter number = %q, want 1", ch.Number)
	}
	lines := lineBlocks(ch.Blocks)
	if len(lines) == 0 {
		t.Fatal("no line block")
	}
	var hasVerse, hasHello bool
	for _, s := range lines[0].Segments {
		if s.Kind == SegVerse && s.Number == "1" {
			hasVerse = true
		}
		if s.Kind == SegText && strings.Contains(s.Text, "Hello") {
			hasHello = true
		}
	}
	if !hasVerse || !hasHello {
		t.Errorf("segments = %+v, want verse 1 and Hello text", lines[0].Segments)
	}
}

func TestBuildPreviewInlineFigure(t *testing.T) {
	preview := buildFrom(t, "\\id GEN\n\\c 1\n\\p\n\\v 1 A \\fig Cap|alt=\"Map\" src=\"m.jpg\"\\fig* B.", Options{})
	lines := lineBlocks(preview.Books[0].Chapters[0].Blocks)
	if len(lines) != 1 {
		t.Fatalf("line blocks = %+v, want 1", lines)
	}
	segs := lines[0].Segments
	if len(segs) != 4 || segs[1].Text != "A " || segs[3].Text != " B." ||
		segs[2].Kind != SegStyled || segs[2].Marker != "fig" ||
		len(segs[2].Children) != 1 || segs[2].Children[0].Text != "[Figure: Map]" {
		t.Errorf("segments = %+v, want verse, A, fig span [Figure: Map], B.", segs)
	}
}

func TestBuildPreviewPoetryFlow(t *testing.T) {
	preview := buildFrom(t, "\\id PSA\n\\c 1\n\\q1 \\v 1 Line one\n\\q2 second.", Options{})
	for _, b := range preview.Books[0].Chapters[0].Blocks {
		if b.Kind == BlockLine && b.Marker == "q1" {
			if b.Flow != FlowPoetry {
				t.Errorf("flow = %q, want poetry", b.Flow)
			}
			return
		}
	}
	t.Fatal("no q1 line block found")
}

func TestBuildPreviewHeadingBlocks(t *testing.T) {
	preview := buildFrom(t, "\\id GEN\n\\c 1\n\\s1 The Beginning\n\\p\n\\v 1 Text.", Options{})
	for _, b := range preview.Books[0].Chapters[0].Blocks {
		if b.Kind == BlockHeading {
			if b.Marker != "s1" {
				t.Errorf("marker = %q, want s1", b.Marker)
			}
			var ok bool
			for _, s := range b.Segments {
				if s.Kind == SegText && strings.Contains(s.Text, "Beginning") {
					ok = true
				}
			}
			if !ok {
				t.Errorf("segments = %+v, want Beginning text", b.Segments)
			}
			return
		}
	}
	t.Fatal("no heading block found")
}

func TestBuildPreviewVersePerLine(t *testing.T) {
	source := "\\id GEN\n\\c 1\n\\p\n\\v 1 First. \\v 2 Second."
	merged := buildFrom(t, source, Options{})
	if n := len(lineBlocks(merged.Books[0].Chapters[0].Blocks)); n != 1 {
		t.Fatalf("merged lines = %d, want 1", n)
	}
	split := buildFrom(t, source, Options{VersePerLine: true})
	lines := lineBlocks(split.Books[0].Chapters[0].Blocks)
	if len(lines) != 2 {
		t.Fatalf("split lines = %d, want 2", len(lines))
	}
	for i, want := range []string{"1", "2"} {
		var ok bool
		for _, s := range lines[i].Segments {
			if s.Kind == SegVerse && s.Number == want {
				ok = true
			}
		}
		if !ok {
			t.Errorf("line %d missing verse %s: %+v", i, want, lines[i].Segments)
		}
	}
}

func TestBuildPreviewVersePerLineIgnoresParagraphs(t *testing.T) {
	source := "\\id PSA\n\\c 1\n\\q1\n\\v 1 Blessed\n\\q2 is the man\n\\b\n\\p\n\\v 2 Delight.\n\\s Head\n\\p More of two. \\v 3 Tree."
	blocks := buildFrom(t, source, Options{VersePerLine: true}).Books[0].Chapters[0].Blocks
	var got []string
	for _, b := range blocks {
		if b.Kind == BlockBlank {
			t.Errorf("stanza break kept: %+v", blocks)
		}
		var text strings.Builder
		for _, s := range b.Segments {
			if s.Kind == SegVerse {
				text.WriteString("[" + s.Number + "]")
			}
			text.WriteString(s.Text)
		}
		got = append(got, string(b.Kind)+":"+b.Marker+":"+text.String())
	}
	want := []string{
		"line:q1:[1]Blessed is the man",
		"line:p:[2]Delight.",
		"heading:s:Head",
		"line:p:More of two.",
		"line:p:[3]Tree.",
	}
	if strings.Join(got, "|") != strings.Join(want, "|") {
		t.Errorf("blocks =\n%s\nwant\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
}

// --- ported from the original TypeScript HTML rendering tests ---

func TestRenderEscapesUserText(t *testing.T) {
	html := Render("\\id GEN\n\\c 1\n\\p\n\\v 1 <evil>", Options{})
	if !strings.Contains(html, "&lt;evil&gt;") || strings.Contains(html, "<evil>") {
		t.Errorf("html = %q", html)
	}
}

func TestRenderMarkerClasses(t *testing.T) {
	html := Render("\\id GEN\n\\c 1\n\\p\n\\v 1 \\nd Lord\\nd* here.", Options{})
	if !strings.Contains(html, "usfm-nd") || !strings.Contains(html, "Lord") {
		t.Errorf("html = %q", html)
	}
}

func TestRenderVerseSup(t *testing.T) {
	html := Render("\\id GEN\n\\c 1\n\\p\n\\v 1 Hi", Options{})
	if !strings.Contains(html, `<sup class="usfm-v" data-verse="1">1</sup>`) {
		t.Errorf("html = %q", html)
	}
}

var lineRe = regexp.MustCompile(`class="usfm-line usfm-p`)

func TestRenderMultiVerseParagraph(t *testing.T) {
	if n := len(lineRe.FindAllString(Render(multiVerse, Options{}), -1)); n != 1 {
		t.Errorf("lines = %d, want 1", n)
	}
	if n := len(lineRe.FindAllString(Render(multiVerse, Options{VersePerLine: true}), -1)); n != 2 {
		t.Errorf("versePerLine lines = %d, want 2", n)
	}
	if Render(multiVerse, Options{}) == Render(multiVerse, Options{VersePerLine: true}) {
		t.Error("versePerLine should change the HTML")
	}
}

func TestRenderOmitsParseErrors(t *testing.T) {
	html := Render("\\id GEN\n\\c 1\n\\p\n\\v 1 \\zzz bad", Options{})
	if !strings.HasPrefix(html, `<article class="usfm-document"`) || strings.Contains(html, "<aside") {
		t.Errorf("parse errors should not be rendered: %q", html)
	}
}

// visibleText is the rendered text without markup and verse numbers.
func visibleText(source string, opts Options) string {
	html := Render(source, opts)
	html = regexp.MustCompile(`(?s)^.*?<div class="usfm-chapter-body">`).ReplaceAllString(html, "")
	html = regexp.MustCompile(`<sup[^>]*>[^<]*</sup>`).ReplaceAllString(html, "|")
	return regexp.MustCompile(`<[^>]*>`).ReplaceAllString(html, "")
}

func TestRenderKeepsSpacesAroundInlineMarkup(t *testing.T) {
	tests := []struct{ name, body, want string }{
		{"styled words", `\v 1 The \nd Lord\nd* spoke (\nd God\nd*) to \it him\it* \bd now\bd*.`, `|The Lord spoke (God) to him now.`},
		{"styled part of a word", `\v 1 un\it do\it*ne`, `|undone`},
		{"nested", `\v 1 a \wj b \+nd c\+nd* d\wj* e`, `|a b c d e`},
		{"note", `\v 1 sky\f + \fr 1:6 \ft Or \fqa a canopy \ft or \fqa a vault\ft ; also 7\f* between`, `|sky+1:6 Or a canopy or a vault; also 7 between`},
		{"ref", `\v 1 see \ref John 1:1|JHN 1:1\ref* too`, `|see John 1:1 too`},
		{"line breaks", "\\v 1 one\n\\nd two\\nd*\n  three  \n\\v 2 four", `|one two three |four`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := visibleText("\\id GEN\n\\c 1\n\\p\n"+tt.body, Options{}); got != tt.want {
				t.Errorf("got  %q\nwant %q", got, tt.want)
			}
		})
	}
	if got := visibleText("\\id GEN\n\\c 1\n\\p\n\\v 1 The \\nd Lord\\nd*\n\\q1 spoke. \\v 2 Then", Options{VersePerLine: true}); got != "|The Lord spoke.|Then" {
		t.Errorf("verse per line: %q", got)
	}
}

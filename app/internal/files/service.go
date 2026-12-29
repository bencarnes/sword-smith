package files

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode/utf8"
)

var chapterLinePattern = regexp.MustCompile(`^\s*\\c(\s|$)`)

// ErrNotUTF8 is returned for USFM files that are not UTF-8 text. Their text cannot
// be passed to the frontend intact: the bytes that are not UTF-8 would be replaced,
// and saving would then write the replacements to the file.
var ErrNotUTF8 = errors.New("the file is not UTF-8 text; use another editor to convert it to UTF-8 first")

// Service performs allowlisted file reads and writes.
type Service struct{}

func NewService() *Service {
	return &Service{}
}

// Read returns the content of an allowlisted file. USFM files must be UTF-8.
func (s *Service) Read(path string) ([]byte, error) {
	if !AllowedForRead(path) {
		return nil, fmt.Errorf("%w: %s", ErrAccessDenied, path)
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	if IsUsfmPath(path) && !utf8.Valid(raw) {
		return nil, ErrNotUTF8
	}
	return raw, nil
}

// ReadPickerHeader reads a USFM file line by line until the first \c chapter marker,
// returning only the pre-chapter metadata used to index the file in the sidebar picker.
func (s *Service) ReadPickerHeader(path string) (string, error) {
	if !AllowedForRead(path) {
		return "", fmt.Errorf("%w: %s", ErrAccessDenied, path)
	}

	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	lines := make([]string, 0, 16)
	nonEmpty := false

	for scanner.Scan() {
		line := scanner.Text()
		if strings.TrimSpace(line) != "" {
			nonEmpty = true
		}
		if chapterLinePattern.MatchString(line) {
			break
		}
		lines = append(lines, line)
	}
	if err := scanner.Err(); err != nil {
		return "", err
	}

	if !nonEmpty {
		return "", nil
	}

	header := strings.Join(lines, "\n")
	if strings.TrimSpace(header) == "" {
		return "\\p\n", nil
	}
	return header, nil
}

func (s *Service) Write(path string, content []byte) error {
	if !AllowedForWrite(path) {
		return fmt.Errorf("%w: %s", ErrAccessDenied, path)
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return os.WriteFile(path, content, 0o644)
}

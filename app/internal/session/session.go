package session

// RecentFolder is a recently opened USFM folder.
type RecentFolder struct {
	Path  string `json:"path"`
	Label string `json:"label"`
}

// ApplicationSettings mirrors the frontend settings shape.
type ApplicationSettings struct {
	Theme string `json:"theme"`
	// ReviewerName is put on new review comments. Empty until the user enters one.
	ReviewerName string `json:"reviewerName,omitempty"`
}

// Data is persisted in SwordSmith_Session.json.
type Data struct {
	CurrentFolder string               `json:"currentFolder"`
	RecentFolders []RecentFolder       `json:"recentFolders"`
	Settings      *ApplicationSettings `json:"settings,omitempty"`
}

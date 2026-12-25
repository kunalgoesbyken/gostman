package engine

const (
	LowestStatus  = 100
	HighestStatus = 599
)

func IsValidStatus(status int) bool {
	return status >= LowestStatus && status <= HighestStatus
}

func IsSuccessStatus(status int) bool {
	return status >= 200 && status < 300
}

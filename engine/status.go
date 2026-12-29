package engine

var (
	LowestStatus  = limits.LowestStatus
	HighestStatus = limits.HighestStatus
)

func IsValidStatus(status int) bool {
	return status >= LowestStatus && status <= HighestStatus
}

func IsSuccessStatus(status int) bool {
	return status >= 200 && status < 300
}

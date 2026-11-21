/** Shape of the trip-updates JSON feed (PascalCase, not protobuf JSON). */

export enum Incrementality {
	FullDataset = 0,
	Differential = 1,
}

/** trip_descriptor.schedule_relationship */
export enum TripScheduleRelationship {
	Scheduled = 0,
	Added = 1,
	Unscheduled = 2,
	Canceled = 3,
	Replacement = 5,
	Duplicated = 6,
	Deleted = 7,
}

/** stop_time_update.schedule_relationship */
export enum StopTimeScheduleRelationship {
	Scheduled = 0,
	Skipped = 1,
	NoData = 2,
	Unscheduled = 3,
}

export interface FeedHeader {
	GtfsRealtimeVersion: string;
	incrementality: Incrementality | number;
	Timestamp: number;
}

export interface TripDescriptor {
	TripId: string;
	RouteId: string;
	DirectionId: number;
	StartTime: string;
	StartDate: string;
	schedule_relationship: TripScheduleRelationship | number;
}

export interface VehicleDescriptor {
	Id: string;
	Label: string;
	LicensePlate: string;
}

export interface StopTimeEvent {
	Time: number;
}

export interface StopTimeUpdate {
	StopSequence: number;
	StopId: string;
	Arrival: StopTimeEvent | null;
	Departure: StopTimeEvent | null;
	schedule_relationship: StopTimeScheduleRelationship | number;
}

export interface TripUpdate {
	Trip: TripDescriptor;
	Vehicle: VehicleDescriptor | null;
	StopTimeUpdates: StopTimeUpdate[];
	Timestamp: number;
}

export interface FeedEntity {
	Id: string;
	TripUpdate: TripUpdate;
	Vehicle: null;
	Alert: null;
}

export interface TripUpdatesFeed {
	Header: FeedHeader;
	Entities: FeedEntity[];
}

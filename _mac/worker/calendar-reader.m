#import <Foundation/Foundation.h>
#import <EventKit/EventKit.h>
int main(int argc,const char **argv){@autoreleasepool{
 if(argc!=2)return 1;
 NSString *day=@(argv[1]);
 EKEventStore *store=[EKEventStore new];
 if([day isEqual:@"--connect"] && [EKEventStore authorizationStatusForEntityType:EKEntityTypeEvent]==EKAuthorizationStatusNotDetermined){
  dispatch_semaphore_t done=dispatch_semaphore_create(0);
  [store requestFullAccessToEventsWithCompletion:^(BOOL allowed,NSError *err){dispatch_semaphore_signal(done);}];
  if(dispatch_semaphore_wait(done,dispatch_time(DISPATCH_TIME_NOW,120*NSEC_PER_SEC)))return 2;
 }
 if([EKEventStore authorizationStatusForEntityType:EKEntityTypeEvent]!=EKAuthorizationStatusFullAccess){puts("NO_PERMISSION");return 3;}
 EKCalendar *personal=store.defaultCalendarForNewEvents;
 if(!personal){puts("NO_DEFAULT_CALENDAR");return 5;}
 NSArray *matches=@[personal];
 if([day isEqual:@"--connect"]){printf("Mac 기본 캘린더 · %s\n",personal.title.UTF8String);return 0;}
 NSDateFormatter *fmt=[NSDateFormatter new];
 fmt.locale=[NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];
 fmt.timeZone=[NSTimeZone timeZoneWithName:@"Asia/Seoul"];
 fmt.dateFormat=@"yyyy-MM-dd";
 NSDate *now=NSDate.date;
 if(![day isEqual:[fmt stringFromDate:now]]&&![day isEqual:[fmt stringFromDate:[now dateByAddingTimeInterval:86400]]])return 6;
 NSDate *start=[fmt dateFromString:day],*end=[start dateByAddingTimeInterval:86400];
 NSPredicate *pred=[store predicateForEventsWithStartDate:start endDate:end calendars:matches];
 fmt.dateFormat=@"HH:mm";
 NSMutableArray *rows=[NSMutableArray array];
 for(EKEvent *event in [store eventsMatchingPredicate:pred]){
  if(event.status==EKEventStatusCanceled)continue;
  BOOL declined=NO;
  for(EKParticipant *p in event.attendees)if(p.isCurrentUser && p.participantStatus==EKParticipantStatusDeclined)declined=YES;
  if(declined)continue;
  [rows addObject:@{@"title":event.title?:@"비공개 일정",@"time":event.allDay?@"":[fmt stringFromDate:[event.startDate laterDate:start]]}];
 }
 NSData *out=[NSJSONSerialization dataWithJSONObject:rows options:0 error:nil];
 fwrite(out.bytes,1,out.length,stdout);
 return 0;
}}

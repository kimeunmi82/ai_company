#include <unistd.h>
#import <Foundation/Foundation.h>
#import <EventKit/EventKit.h>
static void emit(id value){
 NSData *out=[NSJSONSerialization dataWithJSONObject:value options:0 error:nil];
 fwrite(out.bytes,1,out.length,stdout);
}
int main(int argc,const char **argv){@autoreleasepool{
 if(argc<2)return 1;
 NSString *cmd=@(argv[1]);
 EKEventStore *store=[EKEventStore new];
 if([cmd isEqual:@"--connect"] && [EKEventStore authorizationStatusForEntityType:EKEntityTypeEvent]==EKAuthorizationStatusNotDetermined){
  dispatch_semaphore_t done=dispatch_semaphore_create(0);
  [store requestFullAccessToEventsWithCompletion:^(BOOL allowed,NSError *err){dispatch_semaphore_signal(done);}];
  if(dispatch_semaphore_wait(done,dispatch_time(DISPATCH_TIME_NOW,120*NSEC_PER_SEC)))return 2;
 }
 if([EKEventStore authorizationStatusForEntityType:EKEntityTypeEvent]!=EKAuthorizationStatusFullAccess){puts("NO_PERMISSION");return 3;}
 NSString *account=[[[NSString stringWithContentsOfFile:@".local/calendar-id" encoding:NSUTF8StringEncoding error:nil] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet] lowercaseString];
 EKCalendar *personal=store.defaultCalendarForNewEvents,*business=nil;
 NSMutableArray *matches=[NSMutableArray array],*choices=[NSMutableArray array];
 NSString *chosen=[NSString stringWithContentsOfFile:@".local/business-calendar" encoding:NSUTF8StringEncoding error:nil];
 for(EKCalendar *c in [store calendarsForEntityType:EKEntityTypeEvent]){
  if(c.source.sourceType!=EKSourceTypeCalDAV)continue;
  [choices addObject:c];
  if(chosen.length?[chosen isEqual:c.calendarIdentifier]:(account.length && [c.title.lowercaseString isEqual:account]))[matches addObject:c];
 }
 if(matches.count==1)business=matches.firstObject;
 if(business && [business.calendarIdentifier isEqual:personal.calendarIdentifier])personal=nil;
 if([cmd isEqual:@"--connect"]){
  if(!business && choices.count && account.length && isatty(0)){
   printf("Google 업무 계정 %s의 캘린더를 선택하세요. 목록에 없으면 0을 입력하세요.\n",account.UTF8String);
   int index=0;
   for(EKCalendar *c in choices)printf("%d. %s · %s\n",++index,c.source.title.UTF8String,c.title.UTF8String);
   char buf[24]={0};
   if(fgets(buf,sizeof(buf),stdin)){
    int n=atoi(buf);
    if(n>0&&n<=index){
     business=choices[n-1];
     [business.calendarIdentifier writeToFile:@".local/business-calendar" atomically:YES encoding:NSUTF8StringEncoding error:nil];
     if([personal.calendarIdentifier isEqual:business.calendarIdentifier])personal=nil;
    }
   }
  }
  printf("Mac 개인 %s · Google 업무 %s\n",personal?"연결됨":"기본 개인 캘린더 확인 필요",business?"연결됨":"Mac 캘린더에서 Google 계정과 캘린더 이름 확인 필요");
  return (personal||business)?0:5;
 }
 if(argc!=4 || ![cmd isEqual:@"--range"])return 1;
 NSDateFormatter *fmt=[NSDateFormatter new];
 fmt.locale=[NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];
 fmt.timeZone=[NSTimeZone timeZoneWithName:@"Asia/Seoul"];
 fmt.dateFormat=@"yyyy-MM-dd";
 NSDate *start=[fmt dateFromString:@(argv[2])],*end=[fmt dateFromString:@(argv[3])];
 if(!start||!end||[end timeIntervalSinceDate:start]<=0||[end timeIntervalSinceDate:start]>86400*62)return 6;
 NSMutableDictionary *out=[NSMutableDictionary dictionary];
 for(NSString *kind in @[@"개인",@"업무"]){
  EKCalendar *cal=[kind isEqual:@"개인"]?personal:business;
  if(!cal)continue;
  NSMutableArray *rows=[NSMutableArray array];out[kind]=rows;
  NSPredicate *pred=[store predicateForEventsWithStartDate:start endDate:end calendars:@[cal]];
  for(EKEvent *e in [store eventsMatchingPredicate:pred]){
   if(e.status==EKEventStatusCanceled)continue;
   BOOL declined=NO;
   for(EKParticipant *p in e.attendees)if(p.isCurrentUser && p.participantStatus==EKParticipantStatusDeclined)declined=YES;
   if(declined)continue;
   [rows addObject:@{@"title":e.title?:@"비공개 일정",@"start":@([e.startDate timeIntervalSince1970]*1000),@"end":@([e.endDate timeIntervalSince1970]*1000),@"allDay":@(e.allDay)}];
  }
 }
 emit(out);return 0;
}}

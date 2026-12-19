#import <Foundation/Foundation.h>
#import <Security/Security.h>
#import <EventKit/EventKit.h>
#include <sys/stat.h>

static NSMutableDictionary *key(void) {
 return [@{(__bridge id)kSecClass:(__bridge id)kSecClassGenericPassword,
           (__bridge id)kSecAttrService:@"local.aioffice.telegram",
           (__bridge id)kSecAttrAccount:@"Alex"} mutableCopy];
}
static NSData *token(void) {
 NSMutableDictionary *q=key();
 q[(__bridge id)kSecReturnData]=@YES;
 CFTypeRef value=NULL;
 if(SecItemCopyMatching((__bridge CFDictionaryRef)q,&value)!=errSecSuccess)return nil;
 return CFBridgingRelease(value);
}
static int store(void) {
 NSData *data=[[NSFileHandle fileHandleWithStandardInput] readDataToEndOfFile];
 NSString *s=[[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
 if(!s || ![s length] || [s rangeOfString:@"^[0-9]+:[A-Za-z0-9_-]{25,}$" options:NSRegularExpressionSearch].location!=0)return 2;
 NSDictionary *update=@{(__bridge id)kSecValueData:data};
 NSMutableDictionary *q=key();
 OSStatus status=SecItemUpdate((__bridge CFDictionaryRef)q,(__bridge CFDictionaryRef)update);
 if(status==errSecItemNotFound){
  [q addEntriesFromDictionary:update];
  status=SecItemAdd((__bridge CFDictionaryRef)q,NULL);
 }
 return status==errSecSuccess?0:3;
}
int main(int argc,const char **argv){@autoreleasepool{
 umask(0077);
 if(argc!=2)return 1;
 NSString *mode=@(argv[1]);
 if([mode isEqual:@"save"])return store();
 if([mode isEqual:@"check"])return token().length?0:3;
 if([mode isEqual:@"forget"]){
  OSStatus s=SecItemDelete((__bridge CFDictionaryRef)key());
  return (s==errSecSuccess||s==errSecItemNotFound)?0:3;
 }
 NSDictionary *jobs=@{@"web":@"preview",@"telegram":@"telegram",@"codex":@"codex-server"};
 if(!jobs[mode])return 1;
 NSString *home=[NSHomeDirectory() stringByAppendingPathComponent:@"Library/Application Support/AI OFFICE"];
 if(![[NSFileManager defaultManager] changeCurrentDirectoryPath:home])return 4;
 if([mode isEqual:@"web"]&&[EKEventStore authorizationStatusForEntityType:EKEntityTypeEvent]==EKAuthorizationStatusNotDetermined){
  EKEventStore *store=[EKEventStore new];
  [store requestFullAccessToEventsWithCompletion:^(BOOL ok,NSError *err){(void)store;}];
 }
 BOOL bot=[mode isEqual:@"telegram"];
 NSData *secret=bot?token():nil;
 if(bot&&!secret.length)return 3;
 NSTask *task=[NSTask new];
 NSString *node=[[NSFileManager defaultManager] isExecutableFileAtPath:@"/opt/homebrew/bin/node"]?@"/opt/homebrew/bin/node":@"/usr/local/bin/node";
 task.executableURL=[NSURL fileURLWithPath:node];
 task.arguments=@[[NSString stringWithFormat:@"worker/%@.mjs",jobs[mode]]];
 NSPipe *pipe=[NSPipe pipe];
 task.standardInput=pipe;
 if(![task launchAndReturnError:nil])return 5;
 if(bot)[pipe.fileHandleForWriting writeData:secret];
 [pipe.fileHandleForWriting closeFile];
 [task waitUntilExit];
 return task.terminationStatus;
}}

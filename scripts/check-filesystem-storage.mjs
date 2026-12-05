import {loadEnvFile} from 'node:process';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import {filesystemConfiguration,prepareFilesystem,checkFilesystem,verifyPersistenceEvent,StorageError} from '../src/lib/backend/filesystem-core.ts';

const report={checkedAt:new Date().toISOString(),readyForUploads:false,readWriteVerified:false,restartVerified:false,redeployVerified:false};
try {
  try{loadEnvFile(fileURLToPath(new URL('../.env.local',import.meta.url)))}catch(error){if(error.code!=='ENOENT')throw new StorageError('ENVIRONMENT_LOAD_FAILED')}
  const args=process.argv.slice(2),command=args[0]??'check',env={...process.env};
  if(args.includes('--production'))env.NODE_ENV='production';
  const position=args.indexOf('--directory');
  if(position>=0){const target=args[position+1];if(!target||target.startsWith('--'))throw new StorageError('DIRECTORY_ARGUMENT_REQUIRED');env[env.NODE_ENV==='production'?'MEDIA_STORAGE_DIR':'MEDIA_LOCAL_STORAGE_DIR']=target}
  const config=filesystemConfiguration(env);
  if(!config)throw new StorageError('STORAGE_PATH_NOT_CONFIGURED');
  report.mode=config.mode;
  if(command==='prepare') {await prepareFilesystem(config);report.prepared=true}
  else if(command==='verify') {const index=args.indexOf('--event'),event=args[index+1];if(index<0||!['restart','redeploy'].includes(event))throw new StorageError('EVENT_ARGUMENT_REQUIRED');await verifyPersistenceEvent(config,event)}
  else if(command!=='check')throw new StorageError('INVALID_COMMAND');
  const result=await checkFilesystem(config,false);
  Object.assign(report,result,{readyForUploads:result.ready,code:result.ready?'FILESYSTEM_READY':'PERSISTENCE_NOT_VERIFIED'});
}catch(error){report.code=error instanceof StorageError?error.code:'FILESYSTEM_CHECK_FAILED'}
report.message=report.readyForUploads?(report.mode==='development'?'Local development read/write checks passed. Hostinger production persistence is not verified.':'Filesystem read/write checks and required persistence evidence passed. The application independently verifies the same gate.'):'Uploads remain disabled. Inspect the actual runtime, select an approved persistent path and complete required read/write and lifecycle checks.';
if(process.env.STORAGE_CHECK_REPORT){try{await writeFile(process.env.STORAGE_CHECK_REPORT,JSON.stringify(report,null,2)+'\n',{flag:'wx'})}catch{report.reportWriteFailed=true;process.exitCode=1}}
console.log(JSON.stringify(report,null,2));
if(!report.readyForUploads)process.exitCode=1;

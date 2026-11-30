/**
 * Alibaba Cloud EDS-AIC uses RPC-style signed OpenAPI calls.
 * Use the official Alibaba Cloud TypeScript SDK transport in the Worker runtime;
 * do not implement a home-grown signature algorithm in this project.
 */
export type AlibabaCloudPhoneRegion="cn-hongkong"|"ap-southeast-1"|"cn-shenzhen"|"cn-beijing"|"cn-shanghai"|"cn-hangzhou";
export type AlibabaCloudPhoneSdkTransport={request(action:string,params:Record<string,string|number|boolean>):Promise<Record<string,unknown>>};
export class AlibabaCloudPhoneClient{
 constructor(private readonly sdk:AlibabaCloudPhoneSdkTransport,private readonly region:AlibabaCloudPhoneRegion){
  if(!sdk||typeof sdk.request!=="function")throw new Error("Alibaba Cloud OpenAPI SDK 尚未初始化。");
 }
 private call(action:string,params:Record<string,string|number|boolean>={}){return this.sdk.request(action,{...params,RegionId:this.region});}
 describeRegions(){return this.call("DescribeRegions");}
 describeSpecs(){return this.call("DescribeSpec",{BizRegionId:this.region});}
 describeImages(){return this.call("DescribeImageList",{BizRegionId:this.region});}
 describeInstanceGroups(instanceGroupIds?:string[]){return this.call("DescribeAndroidInstanceGroups",instanceGroupIds?.length?{"BizRegionId":this.region,"InstanceGroupIds":instanceGroupIds.join(",")}:{"BizRegionId":this.region});}
 describeInstances(instanceIds?:string[]){return this.call("DescribeAndroidInstances",instanceIds?.length?{"BizRegionId":this.region,"InstanceIds":instanceIds.join(",")}:{"BizRegionId":this.region});}
 async createInstanceGroup(input:{instanceGroupName:string;numberOfInstances:number;instanceGroupSpec:string;imageId:string;clientToken:string;chargeType:"PostPaid"|"PrePaid";period?:number;periodUnit?:"Month"|"Year"}){
  if(!/^[A-Za-z\u4e00-\u9fff][A-Za-z0-9\u4e00-\u9fff:_.-]{0,29}$/.test(input.instanceGroupName))throw new Error("雲手機群組名稱格式錯誤。");
  if(!Number.isInteger(input.numberOfInstances)||input.numberOfInstances<1||input.numberOfInstances>100)throw new Error("雲手機數量必須介於 1 到 100。");
  if(!input.instanceGroupSpec||!input.imageId||!input.clientToken)throw new Error("雲手機規格、映像及冪等識別碼不可空白。");
  // Critical billing guard: API creation can incur immediate charges. Never auto-enable AutoPay.
  return this.call("CreateAndroidInstanceGroup",{BizRegionId:this.region,InstanceGroupName:input.instanceGroupName,NumberOfInstances:input.numberOfInstances,InstanceGroupSpec:input.instanceGroupSpec,ImageId:input.imageId,ClientToken:input.clientToken,ChargeType:input.chargeType,AutoPay:false,AutoRenew:false,...(input.period?{Period:input.period}:{}),...(input.periodUnit?{PeriodUnit:input.periodUnit}:{})});
 }
 startInstance(androidInstanceId:string){return this.call("StartAndroidInstance",{AndroidInstanceId:androidInstanceId});}
 stopInstance(androidInstanceId:string){return this.call("StopAndroidInstance",{AndroidInstanceId:androidInstanceId});}
 rebootInstances(instanceIds:string[]){if(!instanceIds.length||instanceIds.length>100)throw new Error("重啟設備數量不正確。");return this.call("RebootAndroidInstancesInGroup",{AndroidInstanceIds:instanceIds.join(",")});}
 resetInstances(instanceIds:string[]){if(!instanceIds.length||instanceIds.length>100)throw new Error("重置設備數量不正確。");return this.call("ResetAndroidInstancesInGroup",{AndroidInstanceIds:instanceIds.join(",")});}
}

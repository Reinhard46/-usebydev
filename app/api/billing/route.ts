import { usebydevAuth, workspaceDatabase } from "../../auth/server";
import { accountConfig } from "../../auth/config";
import { isPlatformOwner } from "../../auth/platform-owner";
import { overviewPath } from "../../admin/destinations";
import { connection, Problem, throttle } from "../../connections/store";
import { trialBilling, testPrice, type RequestStripe } from "./subscription";

export const runtime = "nodejs";
const json = (data:object, status=200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});

async function handle(request:Request, start:boolean) {
  try {
    const price = process.env.USEBYDEV_STRIPE_TEST_PRICE;
    const config = accountConfig();
    if (!price || !config) return json({},404);
    if (start && request.headers.get("origin") !== config.baseURL) return json({},403);
    const auth = await usebydevAuth();
    const db = await workspaceDatabase();
    if (!auth || !db) return json({},503);
    const session = () => auth.api.getSession({headers:request.headers,query:{disableCookieCache:true}});
    const user = (await session())?.user;
    if (!user?.emailVerified || !isPlatformOwner(db,user.id) ||
        request.headers.get("x-build-account") !== encodeURIComponent(user.id)) return json({},403);
    const { value, state } = connection(db,"stripe");
    if (!testPrice(price,value?.mode,state.healthy) || !value?.key || !/^(sk|rk)_test_/.test(value.key))
      return json({},409);
    throttle(db, "billing-sandbox:" + user.id, 12);
    const signal = AbortSignal.any([request.signal,AbortSignal.timeout(18000)]);
    const stripe:RequestStripe = async (path, fields, idempotency) => {
      const response = await fetch("https://api.stripe.com/v1/" + path,{
        method:fields ? "POST" : "GET", redirect:"error", cache:"no-store", signal,
        headers:{Authorization:"Bearer " + value.key, ...(idempotency ? {"Idempotency-Key":idempotency} : {})},
        body:fields ? new URLSearchParams(fields) : undefined,
      });
      if (!response.ok) throw new Error();
      return response.json();
    };
    const result = await trialBilling(db,user.id,price,new URL(overviewPath,config.baseURL).href,stripe,start);
    const current = (await session())?.user;
    if (!current?.emailVerified || current.id !== user.id || !isPlatformOwner(db,user.id) ||
        connection(db,"stripe").state.revision !== state.revision) return json({},409);
    return json(result);
  } catch (e) {
    return json({},e instanceof Problem && e.status === 429 ? 429 : 503);
  }
}

export const GET = (request:Request) => handle(request,false);
export const POST = (request:Request) => handle(request,true);

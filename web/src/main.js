import './style.css';
import contractArtifact from './contract.json';
import { createPublicClient, createWalletClient, custom, http, isAddress, parseEther, formatEther } from 'viem';
import { monadTestnet } from 'viem/chains';

const abi = [
  {type:'function',name:'campaignCount',stateMutability:'view',inputs:[],outputs:[{type:'uint256'}]},
  {type:'function',name:'campaigns',stateMutability:'view',inputs:[{type:'uint256'}],outputs:[{type:'address'},{type:'uint64'},{type:'uint32'},{type:'uint32'},{type:'uint256'},{type:'bool'},{type:'string'}]},
  {type:'function',name:'joined',stateMutability:'view',inputs:[{type:'uint256'},{type:'address'}],outputs:[{type:'bool'}]},
  {type:'function',name:'createCampaign',stateMutability:'nonpayable',inputs:[{type:'string'},{type:'address'},{type:'uint256'},{type:'uint32'},{type:'uint64'}],outputs:[{type:'uint256'}]},
  {type:'function',name:'join',stateMutability:'payable',inputs:[{type:'uint256'}],outputs:[]},
  {type:'function',name:'withdraw',stateMutability:'nonpayable',inputs:[{type:'uint256'}],outputs:[]},
  {type:'function',name:'refund',stateMutability:'nonpayable',inputs:[{type:'uint256'}],outputs:[]}
];
const rpc = createPublicClient({chain:monadTestnet,transport:http('https://testnet-rpc.monad.xyz')});
let wallet, account, address = localStorage.getItem('bulktogether-contract') || '';
let mode = 'demo';
const provider = () => window.ethereum?.providers?.find(p=>p.isMetaMask) || (window.ethereum?.isMetaMask ? window.ethereum : undefined);
const app = document.querySelector('#app');
const short = a => `${a.slice(0,6)}…${a.slice(-4)}`;
const el = (tag, cls, content) => {const n=document.createElement(tag); if(cls)n.className=cls; if(content!==undefined)n.textContent=content; return n;};
const link = (label, href) => {const a=el('a','text-link',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;};
const button = (label, fn, className='') => {const b=el('button',className,label);b.onclick=fn;return b;};
const status = (message, error=false) => {const s=document.querySelector('#status');s.textContent=message;s.className=error?'error':'';};
const confirmed = hash => {const s=document.querySelector('#status');s.replaceChildren(el('span','','Done. Your action is recorded on Monad Testnet. '),link('View the record ↗',`https://testnet.monadscan.com/tx/${hash}`));s.className='success';};
const contractReady = () => {if(!isAddress(address)) throw new Error('Enter a deployed BulkTogether contract address first.');};
const switchMode = next => {mode=next;render();};
const demoSeed = () => ({bonus:0,nextId:3,orders:[
  {id:1,title:'Reusable coffee cups',price:2,target:3,joined:2,userJoined:false,expired:false,paid:false,refunded:false},
  {id:2,title:'Community pantry boxes',price:3,target:3,joined:1,userJoined:true,expired:true,paid:false,refunded:false}
]});
let demo=demoSeed(), demoNotice='';
const demoBalance = () => 20+demo.bonus-demo.orders.reduce((total,order)=>total+(order.userJoined&&!order.refunded?order.price:0),0);
const demoHeld = () => demo.orders.reduce((total,order)=>total+(order.userJoined&&!order.refunded&&!order.paid?order.price:0),0);
const updateDemo = (change,message) => {change();demoNotice=message;render();};
function demoCard(order){
  const full=order.joined>=order.target;
  const state=order.paid?'SELLER PAID':full?'GROUP FULL':order.expired?order.refunded?'REFUNDED':'DEADLINE MISSED':'OPEN';
  const card=el('article','card demo-card');card.id=`demo-order-${order.id}`;
  const top=el('div','cardtop');top.append(el('span','',`GROUP / ${String(order.id).padStart(3,'0')}`),el('span','state',state));card.append(top);
  card.append(el('h3','',order.title));
  const price=el('div','price');price.append(el('strong','',String(order.price)),el('small','','demo coins per buyer'));card.append(price);
  card.append(el('p','count',`${order.joined} of ${order.target} buyers joined`));
  const meter=el('div','progress');const fill=el('div');fill.style.width=`${Math.min(100,order.joined/order.target*100)}%`;meter.append(fill);card.append(meter);
  const explanation=order.paid?'The group filled. The seller collected the group payment.':full?'The group filled. Its payment is ready for the seller.':order.expired?order.refunded?'Your share was returned to your demo wallet.':'The deadline passed. You can take your share back.':order.userJoined?'Your share is held while the group waits for more buyers.':'Join this group or add example buyers to fill it.';
  card.append(el('p','card-meta',explanation));
  const actions=el('div','actions');
  if(!full&&!order.expired){
    if(!order.userJoined)actions.append(button(`Join as buyer · pay ${order.price}`,()=>{
      if(demoBalance()<order.price){demoNotice='Not enough demo coins. Add more from the wallet box.';render();return;}
      updateDemo(()=>{order.userJoined=true;order.joined++;},`You joined “${order.title}”. ${order.price} demo coins are now held under the group rules.`);
    },'primary'));
    if(order.joined<order.target-1||order.userJoined)actions.append(button('Add example buyer',()=>updateDemo(()=>{order.joined++;},`Another buyer joined “${order.title}”.`),'secondary'));
    actions.append(button('End deadline now',()=>updateDemo(()=>{order.expired=true;},`The deadline passed for “${order.title}”. Buyers can now claim their own shares.`),'quiet'));
  }
  if(full&&!order.paid)actions.append(button('Act as seller · collect payment',()=>updateDemo(()=>{order.paid=true;},`The seller collected ${order.price*order.target} demo coins from “${order.title}”.`),'primary'));
  if(order.expired&&!full&&order.userJoined&&!order.refunded)actions.append(button(`Get my ${order.price} coins back`,()=>updateDemo(()=>{order.refunded=true;},`${order.price} demo coins returned to your wallet from “${order.title}”.`),'primary'));
  card.append(actions);
  return card;
}
function renderDemo(section){
  section.id='demo-start';
  const spotlight=el('div','demo-spotlight');
  const left=el('div');left.append(el('div','eyebrow','INTERACTIVE PRESENTATION'),el('h3','','You control the whole story.'),el('p','','These are demo coins, not real money. Play the buyer, another buyer, and the seller to see both outcomes. Every button works without MetaMask.'));
  const first=demo.orders.find(order=>order.id===1),second=demo.orders.find(order=>order.id===2);
  const nextStep=!first.userJoined?'First: join the coffee cup group as a buyer.':!first.paid?'Next: act as the seller and collect the full group payment.':!second.refunded?'Finally: claim the refund from the group that missed its deadline.':'You finished both outcomes. Create your own group below or start over.';
  left.append(el('p','next-step',nextStep));spotlight.append(left);
  const walletBox=el('div','demo-wallet');walletBox.append(el('span','wallet-label','YOUR DEMO WALLET'),el('strong','',`${demoBalance()} coins`),el('p','',`${demoHeld()} coins held in groups`));walletBox.append(button('Add 10 demo coins',()=>updateDemo(()=>{demo.bonus+=10;},'10 demo coins added to your wallet.'),'quiet'));spotlight.append(walletBox);section.append(spotlight);
  if(demoNotice)section.append(el('div','demo-feedback',demoNotice));
  const grid=el('div','grid');demo.orders.forEach(order=>grid.append(demoCard(order)));section.append(grid);
  const create=el('div','demo-create');create.append(el('div','eyebrow','YOUR TURN'),el('h3','','Create your own group'),el('p','','Set the price and buyer target. Then use the same buttons to join it, fill it, or end its deadline.'));
  const form=el('form','demo-form');
  const makeField=(label,name,value,min,max,type='text')=>{const wrap=el('label','field');wrap.append(el('span','',label));const input=el('input');input.name=name;input.type=type;input.required=true;input.value=value;if(type==='number'){input.min=String(min);input.max=String(max);input.step='1';}else input.maxLength=max;wrap.append(input);form.append(wrap);};
  makeField('What are people buying?','title','Neighborhood power banks',1,60);
  makeField('Coins per buyer','price','2',1,10,'number');
  makeField('Buyers needed','target','3',2,8,'number');
  const submit=el('button','primary','Create demo group →');submit.type='submit';form.append(submit);
  form.onsubmit=e=>{e.preventDefault();const data=new FormData(form);const title=String(data.get('title')).trim(),price=Number(data.get('price')),target=Number(data.get('target'));
    if(!title||!Number.isInteger(price)||price<1||price>10||!Number.isInteger(target)||target<2||target>8){demoNotice='Please enter a name, a price from 1 to 10, and a buyer target from 2 to 8.';render();return;}
    const id=demo.nextId++;updateDemo(()=>{demo.orders.unshift({id,title,price,target,joined:0,userJoined:false,expired:false,paid:false,refunded:false});},`“${title}” is ready. Join as a buyer to begin.`);
    requestAnimationFrame(()=>document.querySelector(`#demo-order-${id}`)?.scrollIntoView({behavior:'smooth',block:'center'}));
  };
  create.append(form);section.append(create);
  const next=el('div','demo-next');next.append(el('strong','','What would Monad add?'),el('p','','In this presentation, the coins and groups live only in this page. On Monad Testnet, the published rules hold buyers’ test coins. The site cannot change the price or release them early. A buyer can claim a refund after a missed deadline.'));
  next.append(button('Reset the presentation',()=>updateDemo(()=>{demo=demoSeed();},'Presentation reset. Start by joining the coffee cup group.'),'secondary'),button('See Monad Testnet setup →',()=>switchMode('live'),'quiet'));section.append(next);
}
async function connect() {
  const metamask=provider();
  if(!metamask) throw new Error('MetaMask is unavailable here. Open this URL in Chrome with the MetaMask extension, or in MetaMask’s mobile browser.');
  wallet=createWalletClient({chain:monadTestnet,transport:custom(metamask)});
  const accounts=await wallet.requestAddresses(); account=accounts[0];
  const chainId=await wallet.getChainId();
  if(chainId!==10143){
    try{await wallet.switchChain({id:10143});}
    catch(e){if(e.code===4902||e.cause?.code===4902){await wallet.addChain({chain:monadTestnet});await wallet.switchChain({id:10143});}else throw e;}
  }
  await render();
}
async function send(name,args=[],value=0n){
  contractReady(); if(!account) throw new Error('Connect MetaMask first.');
  if(await wallet.getChainId()!==10143) throw new Error('Switch MetaMask to Monad Testnet before sending.');
  status('Checking the group rules and network fee…');
  await rpc.simulateContract({address,abi,functionName:name,args,account,value});
  const gas=await rpc.estimateContractGas({address,abi,functionName:name,args,account,value});
  const gasLimit=gas+gas/10n;
  status('Check the amount and approve this action in MetaMask…');
  const hash=await wallet.writeContract({address,abi,functionName:name,args,account,value,gas:gasLimit,chain:monadTestnet});
  status('Recording your action on Monad Testnet…');
  const receipt=await rpc.waitForTransactionReceipt({hash});
  if(receipt.status!=='success') throw new Error('Transaction reverted.');
  await render();
  confirmed(hash);
}
async function deploy(){
  if(!account) throw new Error('Connect MetaMask first.');
  const chainId=await wallet.getChainId();if(chainId!==10143)throw new Error('Switch MetaMask to Monad Testnet.');
  status('Checking the network fee to publish the shared rules…');
  const gas=await rpc.estimateGas({account,data:contractArtifact.bytecode});
  status('Approve publishing the shared rules in MetaMask…');
  const hash=await wallet.deployContract({abi:contractArtifact.abi,bytecode:contractArtifact.bytecode,account,chain:monadTestnet,gas:gas+gas/10n});
  status('Publishing the shared rules on Monad Testnet…');
  const receipt=await rpc.waitForTransactionReceipt({hash});
  if(receipt.status!=='success'||!receipt.contractAddress)throw new Error('Deployment failed.');
  address=receipt.contractAddress;localStorage.setItem('bulktogether-contract',address);
  await render();confirmed(hash);
}
function action(fn){return async(...args)=>{try{await fn(...args);}catch(e){status(e.shortMessage||e.message||String(e),true);}};}
function field(form,label,name,type='text',placeholder=''){
  const wrap=el('label','field');wrap.append(el('span','',label));const input=el('input');input.name=name;input.type=type;input.placeholder=placeholder;input.required=true;wrap.append(input);form.append(wrap);
  if(type==='number'){input.step=name==='price'?'any':'1';input.min=name==='price'?'0.000000000000000001':'1';}
}
async function render(){
  app.replaceChildren();
  const header=el('header','topbar');const headerInner=el('div','top-inner');header.append(headerInner);
  const brand=el('div','brand');brand.append(el('span','brand-mark','B/'),el('span','brand-name','BulkTogether'));headerInner.append(brand);
  const headerRight=el('div','header-right');headerRight.append(el('span','network-pill',mode==='demo'?'●  PRACTICE MODE':'●  MONAD TESTNET'));
  headerRight.append(button(mode==='demo'?'Start the demo ↓':account?short(account):'Connect MetaMask ↗',mode==='demo'?()=>document.querySelector('#demo-start')?.scrollIntoView({behavior:'smooth'}):action(connect),'connect'));headerInner.append(headerRight);app.append(header);
  const main=el('main','container');app.append(main);
  if(mode==='live'&&!provider()){
    const walletHelp=el('div','wallet-help');walletHelp.append(el('strong','','MetaMask is needed for transactions. '),el('span','','This browser has no MetaMask provider. Open this page in a browser with the MetaMask extension.'));
    walletHelp.append(button('Copy page address',action(async()=>{await navigator.clipboard.writeText(window.location.href);status('Page address copied. Paste it into Chrome with MetaMask.');}),'secondary'));
    main.append(walletHelp);
  }
  const hero=el('section','hero');const heroCopy=el('div','hero-copy');hero.append(heroCopy);
  heroCopy.append(el('div','eyebrow','GROUP BUYING, MADE SIMPLE'),el('h1','', 'Buy together. Know the rules.'));
  heroCopy.append(el('p','hero-lede','A seller offers one price if enough people join before a deadline. Everyone pays their own share. If the group fills, the seller can collect. If it does not, each buyer can get their share back.'));
  if(mode==='demo')heroCopy.append(button('Start the 60-second demo ↓',()=>document.querySelector('#demo-start')?.scrollIntoView({behavior:'smooth'}),'primary hero-cta'));
  const heroSteps=el('div','hero-steps');heroSteps.append(el('span','','01  Pick a group'),el('span','','02  Join with your share'),el('span','','03  Group fills or you get a refund'));heroCopy.append(heroSteps);
  const diagram=el('div','diagram');diagram.append(el('div','diagram-label','HOW A GROUP ORDER WORKS'));
  const avatars=el('div','avatars');['A','B','C','+'].forEach((v,i)=>avatars.append(el('div',i===3?'avatar avatar-open':'avatar',v)));diagram.append(avatars);
  diagram.append(el('div','diagram-line','3 / 4 places filled'));
  const meter=el('div','diagram-meter');meter.append(el('div'));diagram.append(meter);
  diagram.append(el('p','diagram-foot','One more buyer completes this example order.'));diagram.append(el('div','example-tag','ILLUSTRATION · NOT A LIVE OFFER'));hero.append(diagram);main.append(hero);
  const message=el('div','', '');message.id='status';message.setAttribute('role','status');main.append(message);
  const modeRow=el('div','mode-row');modeRow.append(button('Interactive demo',()=>switchMode('demo'),mode==='demo'?'mode-active':'mode-inactive'),button('Monad Testnet setup',()=>switchMode('live'),mode==='live'?'mode-active':'mode-inactive'));main.append(modeRow);
  const section=el('section','listing');const listHead=el('div','section-head');listHead.append(el('div','eyebrow',mode==='demo'?'02 / INTERACTIVE DEMO':'02 / FREE TEST COINS'),el('h2','',mode==='demo'?'Try a group order yourself':'Try a group order with free test coins'));section.append(listHead);main.append(section);
  if(mode==='demo'){renderDemo(section);const footer=el('footer','footer');footer.append(el('strong','','BULKTOGETHER / PRESENTATION DEMO'),el('p','','All coins and group orders on this screen are simulated in your browser. No money moves.'));main.append(footer);return;}
  const guide=el('div','live-guide');
  guide.append(el('div','guide-title','Before you join'));
  const guideList=el('ol','guide-list');
  const addGuide=(title,description,actionNode)=>{const item=el('li');const copy=el('div');copy.append(el('strong','',title),el('p','',description));item.append(copy);if(actionNode)item.append(actionNode);guideList.append(item);};
  addGuide('Get MetaMask','MetaMask is the wallet app that asks you to approve each payment or refund. Never share its secret recovery phrase.',link('Get MetaMask ↗','https://metamask.io/download/'));
  addGuide('Get free test coins','Test MON is for trying this app. It has no cash value. The faucet sends it to your wallet address.',link('Open test coin faucet ↗','https://faucet.monad.xyz/'));
  addGuide('Connect and choose Monad Testnet','Tap Connect MetaMask. The site will ask your wallet to use Monad Testnet. Check each request before approving it.',button(account?`Connected: ${short(account)}`:'Connect MetaMask',action(connect),'secondary'));
  guide.append(guideList);section.append(guide);
  const explain=el('details','plain-details');explain.append(el('summary','','Where does my payment go?'),el('p','','Your test coins go to a shared rule book on Monad Testnet called a smart contract. It releases the group’s payment to the named seller only when the target is met. If the deadline passes before that, each buyer can ask the contract to return their own share. The website shows these rules, but it cannot verify the seller or delivery.'));section.append(explain);
  const panelRow=el('div','panel-row');main.append(panelRow);
  const setup=el('details','panel');setup.id='setup';setup.open=!isAddress(address);
  const setupSummary=el('summary','','For organizers: set up the shared rules');setup.append(setupSummary);
  setup.append(el('p','muted','The organizer publishes the smart contract once. That is the shared rule book for every group order. Deploying costs a small amount of free test MON and requires approval in MetaMask.'));
  setup.append(button('Publish rules with MetaMask ↗',action(deploy),'secondary'));
  const row=el('div','row');const input=el('input','address');input.placeholder='0x… deployed contract address';input.value=address;input.setAttribute('aria-label','Contract address');row.append(input);
  row.append(button('Use address',action(async()=>{if(!isAddress(input.value))throw new Error('Enter a valid contract address.');const code=await rpc.getCode({address:input.value});if(!code||code==='0x')throw new Error('No contract code found at this address on Monad Testnet.');address=input.value;localStorage.setItem('bulktogether-contract',address);await render();}),'primary'));setup.append(row);panelRow.append(setup);
  const create=el('details','panel');create.append(el('summary','','For organizers: create a group order'));
  create.append(el('p','muted','Choose the seller, price, number of buyers, and deadline. Once published, those rules cannot be changed.'));
  const form=el('form','form');field(form,'What is the product?','title','text','Power banks');field(form,'Seller wallet address','supplier','text','0x…');field(form,'Price for each buyer (test MON)','price','number','0.1');field(form,'How many buyers are needed?','target','number','3');field(form,'Last day to join','deadline','datetime-local');
  form.append(button('Create this group ↗',()=>{},'primary'));form.onsubmit=action(async(e)=>{e.preventDefault();const data=new FormData(form);const title=String(data.get('title')).trim(),supplier=String(data.get('supplier')).trim(),target=Number(data.get('target')),deadline=Math.floor(new Date(String(data.get('deadline'))).getTime()/1000);
    if(!title||title.length>120||!isAddress(supplier)||!Number.isInteger(target)||target<1||target>10000||!Number.isFinite(deadline)||deadline<=Date.now()/1000)throw new Error('Check the title, supplier, target and future deadline.');
    const price=parseEther(String(data.get('price')));if(price<=0n)throw new Error('Price must be above zero.');await send('createCampaign',[title,supplier,price,target,BigInt(deadline)]);});
  create.append(form);panelRow.append(create);
  const footer=el('footer','footer');footer.append(el('strong','','BUILT FOR THE GROUP.'));footer.append(el('p','','Test MON only. A completed order does not verify the supplier, the discount, or delivery.'));main.append(footer);
  if(!isAddress(address)){const empty=el('div','empty');empty.append(el('span','empty-icon','↗'),el('h3','','No live group orders yet.'),el('p','','The organizer needs to publish the shared rules first. Open “For organizers: set up the shared rules” below. You can still try both outcomes in Practice.'));section.append(empty);return;}
  try{
    const count=await rpc.readContract({address,abi,functionName:'campaignCount'});
    if(count===0n){const empty=el('div','empty');empty.append(el('span','empty-icon','◎'),el('h3','','The first order starts here.'),el('p','','No live offers on this contract yet. Open “Start a group order” below to create one.'));section.append(empty);return;}
    const grid=el('div','grid');section.append(grid);
    for(let id=count;id>0n;id--){
      const [supplier,deadline,target,funded,unitPrice,paid,title]=await rpc.readContract({address,abi,functionName:'campaigns',args:[id]});
      const card=el('article','card');const expired=Date.now()/1000>=Number(deadline),full=funded===target;
      const state=full?(paid?'Supplier paid':'Fully funded'):(expired?'Refunds available':'Open');
      const cardTop=el('div','cardtop');cardTop.append(el('span','',`ORDER / ${String(id).padStart(3,'0')}`),el('span','state',state));card.append(cardTop);
      card.append(el('h3','',title));const price=el('div','price');price.append(el('strong','',formatEther(unitPrice)),el('small','','test MON / person'));card.append(price);
      card.append(el('p','count',`${funded} of ${target} places filled`));
      const progress=el('div','progress');const fill=el('div');fill.style.width=`${Number(funded)*100/Number(target)}%`;progress.append(fill);card.append(progress);
      card.append(el('p','card-meta',`Deadline  ${new Date(Number(deadline)*1000).toLocaleString()}`));
      card.append(el('p','card-meta',`Supplier  ${short(supplier)}`));
      const controls=el('div','actions');
      if(!full&&!expired)controls.append(button(`Join for ${formatEther(unitPrice)} test MON`,action(()=>send('join',[id],unitPrice)),'primary'));
      if(full&&!paid&&account?.toLowerCase()===supplier.toLowerCase())controls.append(button('Collect group payment',action(()=>send('withdraw',[id])),'primary'));
      if(!full&&expired&&account){const mine=await rpc.readContract({address,abi,functionName:'joined',args:[id,account]});if(mine)controls.append(button('Get my share back',action(()=>send('refund',[id])),'primary'));}
      card.append(controls);grid.append(card);
    }
  }catch(e){section.append(el('p','error',`Could not load campaigns: ${e.shortMessage||e.message}`));}
}
provider()?.on?.('accountsChanged',accounts=>{account=accounts[0];render();});
provider()?.on?.('chainChanged',()=>render());
if(provider()){
  wallet=createWalletClient({chain:monadTestnet,transport:custom(provider())});
  wallet.getAddresses().then(accounts=>{account=accounts[0];render();}).catch(()=>render());
}else render();

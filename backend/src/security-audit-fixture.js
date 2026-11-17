import {demoState} from './data/demoData.js';
for(const role of ['RENTAL_ADMIN','STAFF'])demoState.users.push({id:`audit-${role}`,email:`${role.toLowerCase()}@audit.example`,password:'demo123',name:'Akun Uji',role,companyId:'company-islandmotion',verificationStatus:'VERIFIED'});
const fixtures=[
 {suffix:'a',companyId:'company-balimove',branchId:'branch-kuta',vehicleId:'veh-avanza',customerId:'usr-customer'},
 {suffix:'b',companyId:'company-islandmotion',branchId:'branch-seminyak',vehicleId:'veh-nmax',customerId:'usr-pending'}
];
demoState.paymentOrders=[];
demoState.vehicleObligations=[];
for(const f of fixtures){
 const reservationId=`audit-res-${f.suffix}`,rentalId=`audit-rental-${f.suffix}`;
 demoState.reservations.push({id:reservationId,...f,startDate:'2027-01-01',endDate:'2027-01-04',rentalDays:3,rentalAmount:300,depositAmount:100,totalAmount:400,status:'CONFIRMED',createdAt:'2026-01-01T00:00:00Z'});
 demoState.rentals.push({id:rentalId,reservationId,...f,startDate:'2027-01-01',endDate:'2027-01-04',status:'ACTIVE',createdAt:'2026-01-01T00:00:00Z'});
 demoState.paymentOrders.push({id:`audit-order-${f.suffix}`,orderNumber:`TRX-TEST-${f.suffix}`,purpose:'RESERVATION',reservationId,companyId:f.companyId,customerId:f.customerId,amount:400,provider:'INTERNAL_MANUAL',status:'PENDING',expiresAt:'2099-01-01T00:00:00Z',createdAt:'2026-01-01T00:00:00Z'});
 demoState.vehicleObligations.push({id:`audit-obligation-${f.suffix}`,companyId:f.companyId,vehicleId:f.vehicleId,category:'TAX',title:'Uji pajak',status:'PENDING',dueDate:'2099-01-01',amount:1});
}
demoState.agreements.find(a=>a.id==='agr-balimove').documentPath='data:application/pdf;base64,'+Buffer.from('%PDF-1.7\nUJI\n%%EOF').toString('base64');

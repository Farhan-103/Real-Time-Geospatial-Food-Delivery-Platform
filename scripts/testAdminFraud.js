const axios = require('axios');
require('dotenv').config();

async function testAdmin() {
  try {
    const loginRes = await axios.post('http://localhost:5000/api/auth/login', {
      email: 'admin@yourproject.com',
      password: 'ChooseYourOwnStrongPassword123!'
    });
    
    const token = loginRes.data.token;
    
    const res1 = await axios.get('http://localhost:5000/api/admin/fraud/orders', {
      headers: { Authorization: `Bearer ${token}` }
    });
    const flag = res1.data.data[0];
    console.log("Found flag:", flag._id);
    
    const res2 = await axios.put(`http://localhost:5000/api/admin/fraud/orders/${flag._id}/action`, { action: 'approve' }, {
      headers: { Authorization: `Bearer ${token}` }
    });
    console.log("Success:", res2.data);
    
  } catch (err) {
    console.error("Error:", err.response ? err.response.data : err.message);
  }
}
testAdmin();

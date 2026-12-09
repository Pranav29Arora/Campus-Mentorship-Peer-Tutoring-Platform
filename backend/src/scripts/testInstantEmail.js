const { sendBookingEmail } = require('../utils/sendEmail');

async function testInstantEmail() {
  console.log('Testing Instant Booking Email Dispatch...\n');
  const startTime = Date.now();

  const mentor = {
    name: 'Aayush Sharma',
    email: 'doomraparth26@gmail.com'
  };

  const student = {
    name: 'Pranav Arora',
    email: 'arorapranav0129@gmail.com'
  };

  const slot = {
    date: '2026-10-30',
    startTime: '10:00 AM',
    endTime: '11:00 AM',
    subject: 'Data Structures & Algorithms'
  };

  const result = await sendBookingEmail(mentor, student, slot);
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);

  console.log(`\n⏱️ Total Dispatch Time: ${elapsed} seconds`);
  console.log('Result:', JSON.stringify(result, null, 2));

  if (!result.success) {
    throw new Error('Email dispatch failed!');
  }

  console.log('\n🎉 INSTANT EMAIL DISPATCH TEST PASSED SUCCESSFULLY!');
}

testInstantEmail().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});

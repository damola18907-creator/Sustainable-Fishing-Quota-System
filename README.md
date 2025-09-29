# 🌊 Sustainable Fishing Quota System

Welcome to a revolutionary Web3 solution for combating overfishing and promoting sustainable marine practices! This project uses the Stacks blockchain and Clarity smart contracts to enforce fishing quotas, track real-time catches via IoT sensors on vessels, and ensure transparent compliance. By leveraging blockchain, it prevents fraud, enables verifiable reporting, and incentivizes responsible fishing in a decentralized manner.

## ✨ Features

🔒 Enforce government or community-set fishing quotas immutably  
📡 Integrate with blockchain-linked sensors for automated catch tracking  
✅ Real-time verification of compliance to prevent overfishing  
💰 Tokenized quota system for trading unused allowances (if permitted)  
⚖️ Automated penalties and rewards for adherence or violations  
📊 Generate transparent reports for regulators, NGOs, and stakeholders  
🚫 Prevent tampering with catch data through cryptographic proofs  
🌍 Support for multi-region quotas to address global fishing challenges  

## 🛠 How It Works

This system addresses the real-world problem of overfishing, which depletes marine ecosystems and threatens food security. By using Clarity smart contracts on the Stacks blockchain, it creates a tamper-proof ledger for quota allocation, catch logging, and enforcement. Fishermen equip vessels with IoT sensors that hash and submit catch data to the blockchain via oracles. Regulators can monitor compliance without centralized trust, reducing corruption and enabling data-driven policy adjustments.

**For Fishermen/Vessel Owners**  
- Register your vessel and get allocated quotas based on licenses.  
- Sensors automatically log catches (e.g., weight, species) and submit hashed data to the blockchain.  
- Check remaining quota in real-time and trade excess if allowed.  
- Receive rewards (e.g., tokens) for staying under quota.  

**For Regulators/Auditors**  
- Set and update quotas via governance contracts.  
- Verify catch logs against quotas for instant compliance checks.  
- Enforce penalties automatically, such as quota reductions or fines.  
- Access aggregated reports for ecosystem health monitoring.  

**For Environmental Groups/Stakeholders**  
- Query public data for transparency on fishing activities.  
- Participate in governance to propose sustainable changes.  

The project involves 8 smart contracts written in Clarity, each handling a specific aspect for modularity and security:

1. **UserRegistry.clar**: Manages registration of users (fishermen, vessels, regulators) with identity verification and role assignment.  
2. **QuotaAllocator.clar**: Allocates and manages fishing quotas per user, region, or species, with initial setup by authorized entities.  
3. **CatchLogger.clar**: Records sensor-submitted catch data (hashed for privacy) and timestamps it immutably.  
4. **SensorOracle.clar**: Acts as an oracle to validate and ingest data from IoT sensors, ensuring only trusted devices submit entries.  
5. **ComplianceVerifier.clar**: Checks logged catches against allocated quotas and flags violations in real-time.  
6. **PenaltyEnforcer.clar**: Automatically applies penalties (e.g., quota deductions) or rewards based on compliance results.  
7. **QuotaToken.clar**: Implements a fungible token (STX-based or custom) for quota trading, with transfer restrictions.  
8. **GovernanceReporter.clar**: Handles DAO-like governance for quota updates and generates verifiable reports from aggregated data.

That's it! Deploy these contracts on Stacks, integrate with sensor APIs, and watch sustainable fishing become a reality.
// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @notice Testnet prototype for fixed-price group purchases with pull refunds.
/// @dev Reaching the target releases funds to the supplier; it does not prove delivery.
contract BulkTogether is ReentrancyGuard {
    struct Campaign {
        address payable supplier;
        uint64 deadline;
        uint32 target;
        uint32 funded;
        uint256 unitPrice;
        bool paid;
        string title;
    }
    uint256 public campaignCount;
    mapping(uint256 => Campaign) public campaigns;
    mapping(uint256 => mapping(address => bool)) public joined;

    error InvalidCampaign();
    error InvalidTerms();
    error Closed();
    error WrongAmount();
    error AlreadyJoined();
    error NotSupplier();
    error NotRefundable();
    error TransferFailed();

    event CampaignCreated(uint256 indexed id, address indexed supplier, uint256 unitPrice, uint32 target, uint64 deadline, string title);
    event Joined(uint256 indexed id, address indexed buyer);
    event SupplierPaid(uint256 indexed id, address indexed supplier, uint256 amount);
    event Refunded(uint256 indexed id, address indexed buyer, uint256 amount);

    function createCampaign(string calldata title, address payable supplier, uint256 unitPrice, uint32 target, uint64 deadline) external returns (uint256 id) {
        if (bytes(title).length == 0 || bytes(title).length > 120 || supplier == address(0) || unitPrice == 0 || target == 0 || deadline <= block.timestamp) revert InvalidTerms();
        id = ++campaignCount;
        campaigns[id] = Campaign(supplier, deadline, target, 0, unitPrice, false, title);
        emit CampaignCreated(id, supplier, unitPrice, target, deadline, title);
    }

    function join(uint256 id) external payable {
        Campaign storage c = _campaign(id);
        if (block.timestamp >= c.deadline || c.funded >= c.target) revert Closed();
        if (msg.value != c.unitPrice) revert WrongAmount();
        if (joined[id][msg.sender]) revert AlreadyJoined();
        joined[id][msg.sender] = true;
        c.funded++;
        emit Joined(id, msg.sender);
    }

    function withdraw(uint256 id) external nonReentrant {
        Campaign storage c = _campaign(id);
        if (msg.sender != c.supplier) revert NotSupplier();
        if (c.funded != c.target || c.paid) revert Closed();
        c.paid = true;
        uint256 amount = c.unitPrice * c.target;
        (bool ok,) = c.supplier.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit SupplierPaid(id, c.supplier, amount);
    }

    function refund(uint256 id) external nonReentrant {
        Campaign storage c = _campaign(id);
        if (block.timestamp < c.deadline || c.funded >= c.target || !joined[id][msg.sender]) revert NotRefundable();
        joined[id][msg.sender] = false;
        (bool ok,) = payable(msg.sender).call{value: c.unitPrice}("");
        if (!ok) revert TransferFailed();
        emit Refunded(id, msg.sender, c.unitPrice);
    }

    function _campaign(uint256 id) private view returns (Campaign storage c) {
        if (id == 0 || id > campaignCount) revert InvalidCampaign();
        c = campaigns[id];
    }
}

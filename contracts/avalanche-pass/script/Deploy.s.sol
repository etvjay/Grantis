// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PaidGrantedPass} from "../src/PaidGrantedPass.sol";

interface VmDeploy {
    function envAddress(string calldata name) external view returns (address);
    function envString(string calldata name) external view returns (string memory);
    function startBroadcast() external;
    function stopBroadcast() external;
}

/**
 * @notice Environment-driven deployment script for PaidGrantedPass on Avalanche Fuji.
 * @dev Required env vars:
 *      - FUJI_AXELAR_GATEWAY    (0xC249632c2D40b9001FE907806902f63038B737Ab)
 *      - STELLAR_SOURCE_CHAIN   ("stellar-2026-q1-2")
 *      - AVALANCHE_DEST_CHAIN   ("Avalanche")
 *      - ADMIN_ADDRESS          (deployer / admin address)
 */
contract DeployPaidGrantedPass {
    VmDeploy constant vm = VmDeploy(address(uint160(uint256(keccak256("hevm cheat code")))));

    function run() external returns (PaidGrantedPass pass) {
        address gateway = vm.envAddress("FUJI_AXELAR_GATEWAY");
        string memory sourceChain = vm.envString("STELLAR_SOURCE_CHAIN");
        string memory destChain = vm.envString("AVALANCHE_DEST_CHAIN");
        address admin = vm.envAddress("ADMIN_ADDRESS");

        vm.startBroadcast();
        pass = new PaidGrantedPass(gateway, sourceChain, destChain, admin);
        vm.stopBroadcast();
    }
}
